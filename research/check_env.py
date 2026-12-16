"""Run from the extracted kit or repository with python research/check_env.py."""
import gymnasium as gym
from gymnasium.utils.env_checker import check_env
import numpy as np
from robolab_env import RoboLabEnv


for random_maps in (False, True):
    with RoboLabEnv(random_maps=random_maps) as env:
        check_env(env, skip_render_check=True)
        obs, info = env.reset(seed=42)
        assert env.observation_space.contains(obs)
        for action in ([0], [0, np.nan], [0, 1.01]):
            try:
                env.step(action)
                raise AssertionError("invalid action accepted")
            except ValueError:
                pass
        for step in range(2400):
            obs, reward, terminated, truncated, info = env.step([0, 0])
            assert not terminated and truncated == (step == 2399)
        try:
            env.step([0, 0])
            raise AssertionError("step allowed after truncation")
        except gym.error.ResetNeeded:
            pass
print("Gymnasium checks passed")
