"""Python control callback for the isolated browser interpreter."""
import contextlib
import json
import math
import traceback
from types import SimpleNamespace


class Capture:
    text = ""

    def write(self, text):
        self.text = (self.text + text)[-1024:]
        return len(text)

    def flush(self):
        pass


def _run(data):
    global _control, _memory
    out = Capture()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            req = json.loads(data)
            if "source" in req:
                scope = {"__name__": "__main__"}
                exec(compile(req["source"], "control.py", "exec"), scope)
                _control = scope.get("control")
                if not callable(_control):
                    raise TypeError("def control(obs, memory) 함수를 작성하세요.")
                _memory = {}
                return json.dumps(dict(speed=0, turn=0, log=out.text))
            obs = SimpleNamespace(**req["obs"])
            result = _control(obs, _memory)
            if (not isinstance(result, (list, tuple)) or len(result) != 2 or
                    not all(type(v) in (int, float) and math.isfinite(v) for v in result)):
                raise ValueError("속도와 회전을 유한한 숫자 두 개로 반환하세요. 예: return 1.5, 30")
            return json.dumps(dict(speed=result[0], turn=result[1], log=out.text))
        except BaseException as exc:
            frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == "control.py"]
            line = exc.lineno if isinstance(exc, SyntaxError) else frames[-1].lineno if frames else 0
            detail = "".join(traceback.format_exception_only(type(exc), exc))
            return json.dumps(dict(error=("".join(traceback.format_list(frames[-4:])) + detail)[-2000:],
                                   line=line, log=out.text))
