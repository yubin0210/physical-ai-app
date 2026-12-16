import contextlib
import json
import math
import traceback


class Observation:
    def __init__(self, event):
        self.event = event

    def progress(self):
        return self.event['progress']

    def duration(self):
        return self.event['seconds']

    def collided(self):
        return self.event['collision']

    def picked_up(self):
        return self.event['pickup']

    def reached_goal(self):
        return self.event['success']

    def front(self):
        return self.event['state']['front']

    def action(self):
        return self.event['action']


def _run(data):
    global _reward
    with contextlib.redirect_stdout(None), contextlib.redirect_stderr(None):
        try:
            req = json.loads(data)
            if "source" in req:
                scope = {"__name__": "__main__"}
                exec(compile(req["source"], "reward.py", "exec"), scope)
                _reward = scope.get("reward")
                if not callable(_reward):
                    raise TypeError("def reward(robot) 함수를 작성하세요.")
                scores = []
            else:
                scores = []
                for event in req["events"]:
                    value = _reward(Observation(event))
                    if not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > 1000000:
                        raise ValueError("보상은 절댓값 100만 이하의 유한한 숫자여야 합니다.")
                    scores.append(float(value))
            return json.dumps(dict(speed=0, turn=0, finish=False, log=json.dumps(scores)))
        except BaseException as exc:
            frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == "reward.py"]
            line = exc.lineno if isinstance(exc, SyntaxError) else frames[-1].lineno if frames else 0
            detail = "".join(traceback.format_exception_only(type(exc), exc))
            return json.dumps(dict(error=("".join(traceback.format_list(frames[-4:])) + detail)[-2000:], line=line))
