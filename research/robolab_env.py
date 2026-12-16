"""Gymnasium environment backed by RoboLab's TypeScript simulator over local pipes."""
import json
from pathlib import Path
import subprocess

import gymnasium as gym
import numpy as np

FEATURES = ["distance_3m", "yaw_180", "speed_3mps", "left_24m", "front_24m", "right_24m", "cargo"]


class RoboLabEnv(gym.Env):
    metadata = {"render_modes": []}

    def __init__(self, rig=None, random_maps=False, density=26):
        super().__init__()
        self.rig = json.loads(Path(rig).read_text(encoding="utf-8")) if rig else None
        self.random_maps = random_maps
        if not isinstance(density, int) or not 10 <= density <= 38:
            raise ValueError("density must be 10..38")
        self.density = density
        self.observation_space = gym.spaces.Box(
            np.array([0, -1, -1, 0, 0, 0, 0], dtype=np.float32), 1.0)
        self.action_space = gym.spaces.Box(-1.0, 1.0, shape=(2,), dtype=np.float32)
        self.process = None
        self.done = True

    def _exchange(self, msg):
        if self.process is None:
            bridge = Path(__file__).with_name("bridge.mjs")
            self.process = subprocess.Popen(
                ["node", "--experimental-strip-types", str(bridge)],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding="utf-8", bufsize=1)
        self.process.stdin.write(json.dumps(msg, allow_nan=False) + "\n")
        self.process.stdin.flush()
        line = self.process.stdout.readline()
        if not line:
            raise RuntimeError("Simulator stopped. Check Node.js and bridge.mjs.")
        result = json.loads(line)
        if "error" in result:
            raise ValueError(result["error"])
        if result["features"] != FEATURES:
            raise ValueError("Incompatible observation format")
        self.done = result["terminated"] or result["truncated"]
        return np.array(result["obs"], dtype=np.float32), result

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        self.done = True
        layout_seed = int(self.np_random.integers(0, 2**32))
        obs, r = self._exchange(dict(op="reset", rig=self.rig, random=self.random_maps,
                                     seed=layout_seed, density=self.density))
        return obs, r["info"]

    def step(self, action):
        if self.done:
            raise gym.error.ResetNeeded("Call reset() before step()")
        a = np.asarray(action, dtype=np.float32)
        if not self.action_space.contains(a):
            raise ValueError("Expected two finite actions in [-1, 1]")
        obs, r = self._exchange(dict(op="step", action=a.tolist()))
        return obs, float(r["reward"]), r["terminated"], r["truncated"], r["info"]

    def close(self):
        self.done = True
        p, self.process = self.process, None
        if p:
            p.stdin.close()
            try:
                p.wait(timeout=3)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()
            p.stdout.close()
