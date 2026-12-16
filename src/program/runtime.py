"""One Robot instance and one callback per isolated simulation."""
import contextlib
import json
import math
import sys
import traceback
import types


class _Output:
    def __init__(self):
        self.text = ""

    def write(self, text):
        self.text += text[:max(0, 2048 - len(self.text))]
        return len(text)

    def flush(self):
        pass


def _number(value):
    if not isinstance(value, (float, int)) or not math.isfinite(value):
        raise ValueError("제어값에 유한한 숫자를 입력하세요.")
    return float(value)


class _Lidar:
    def front(self):
        return _state["front"]

    def left(self):
        return _state["left"]

    def right(self):
        return _state["right"]

    def scan(self):
        return tuple(_state["rays"])


class _Motor:
    def set_wheels(self, left, right):
        vmax = _state["max_speed"]
        l = max(-vmax, min(vmax, _number(left)))
        r = max(-vmax, min(vmax, _number(right)))
        turn = math.degrees((l - r) / _state["body"]["track"])
        _command.update(speed=(l + r) / 2, turn=turn)

    def set_power(self, power):
        _command.update(speed=_state["max_speed"] * max(-1, min(1, _number(power))), turn=0)


class Robot:
    lidar = _Lidar()
    motor = _Motor()
    dt = 0.1

    @property
    def tick(self):
        return _state["tick"]

    @property
    def time(self):
        return self.tick / 10

    @property
    def waypoints(self):
        return tuple(map(tuple, _path))

    def design(self):
        return dict(_state["body"])

    def encoders(self):
        return _state["leftTravel"], _state["rightTravel"]

    def position(self):
        return _state["x"], _state["z"]

    def heading(self):
        return _state["angle"]

    def velocity(self):
        return _state["speed"]

    def collided(self):
        return _state["hit"]

    def has_cargo(self):
        return _state["cargo"]

    def drive(self, speed, turn_rate=0):
        _command.update(speed=_number(speed), turn=_number(turn_rate))

    def forward(self, speed=1):
        self.drive(speed)

    def turn(self, degrees_per_second):
        self.drive(0, degrees_per_second)

    def stop(self):
        self.drive(0)

    def finish(self):
        self.stop()
        _command["finish"] = True

    def run(self, update):
        global _callback
        if not callable(update) or _callback is not None:
            raise TypeError("robot.run(update)에 함수를 한 번만 등록하세요.")
        _callback = update


_module = types.ModuleType("robolab")
_module.Robot = Robot
sys.modules["robolab"] = _module
_callback = None


def _run(data):
    global _command, _state, _path
    request = json.loads(data)
    _state = request["state"]
    _command = dict(speed=0, turn=0, finish=False)
    output = _Output()
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
        try:
            if "source" in request:
                _path = request["path"]
                scope = {"__name__": "__main__"}
                exec(compile(request["source"], "main.py", "exec"), scope)
                if _callback is None:
                    raise RuntimeError("robot.run(update)를 마지막에 추가하세요.")
            else:
                _callback()
        except BaseException as exc:
            frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == "main.py"]
            line = exc.lineno if isinstance(exc, SyntaxError) else frames[-1].lineno if frames else 0
            detail = "".join(traceback.format_exception_only(type(exc), exc))
            return json.dumps(dict(error=("".join(traceback.format_list(frames[-4:])) + detail)[-2000:], line=line, log=output.text))
    return json.dumps(dict(**_command, log=output.text))
