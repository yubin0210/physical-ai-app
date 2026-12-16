"""Browser-side Python protocol for the policy editor."""
import contextlib
import json
import math
import random
import traceback
from types import MappingProxyType, SimpleNamespace


class Console:
    def __init__(self):
        self.text = ""

    def write(self, text):
        self.text = (self.text + text)[-2048:]
        return len(text)

    def flush(self):
        pass


def _scope(source, seed):
    random.seed(seed)
    ns = {"__name__": "__main__"}
    exec(compile(source, "policy.py", "exec"), ns)
    if not callable(ns.get("act")):
        raise TypeError("def act(obs, model, memory) 함수를 작성하세요.")
    return ns


def _freeze(obj):
    if isinstance(obj, dict):
        if not all(isinstance(k, str) for k in obj):
            raise TypeError("모델 딕셔너리의 키는 문자열이어야 합니다.")
        return MappingProxyType({k: _freeze(v) for k, v in obj.items()})
    if isinstance(obj, (tuple, list)):
        return tuple(_freeze(v) for v in obj)
    if isinstance(obj, int) and abs(obj) > 2**53 - 1:
        raise ValueError("큰 정수는 문자열로 저장하세요.")
    return obj


def _observation(data):
    return SimpleNamespace(**data, x=data["cell"] % 11, z=data["cell"] // 11)


def _dispatch(req):
    global _user, _model, _data, _actors, _params, _source, _seed
    op = req["op"]
    if op == "init":
        _seed = req["seed"]
        _source = req["source"]
        _actors = {}
        _model = req.get("model", {})
        _user = _scope(_source, _seed)
        return callable(_user.get("train"))
    if op == "data":
        _data = [SimpleNamespace(**s, state=_observation(a), next=_observation(b))
                 for a, b, s in req["samples"]]
        return len(_data)
    if op == "train":
        metric = _user["train"](_model, _data, req["epoch"])
        if metric is not None and (type(metric) not in (float, int) or
                                   not math.isfinite(metric) or abs(metric) > 1e12):
            raise ValueError("train은 지표 숫자(절댓값 10¹² 이하) 또는 None을 반환하세요.")
        return metric
    if op == "freeze":
        _freeze(_model)
        encoded = json.dumps(_model, allow_nan=False, separators=(",", ":"))
        if len(encoded) > 256000:
            raise ValueError("모델이 너무 큽니다. JSON 256,000자 이내로 줄이세요.")
        _model = json.loads(encoded)
        _params = _freeze(_model)
        return _model
    if op == "act":
        actions = []
        for key, state in req["states"]:
            if key not in _actors:
                _actors[key] = (_scope(_source, _seed)["act"], {}, random.getstate())
            act, memory, rng = _actors[key]
            random.setstate(rng)
            d = act(_observation(state), _params, memory)
            if type(d) is not int or not 0 <= d <= 3:
                error = ValueError("act는 북·동·남·서 중 하나를 정수 0~3으로 반환하세요.")
                error.line = getattr(getattr(act, "__code__", None), "co_firstlineno", 0)
                raise error
            _actors[key] = (act, memory, random.getstate())
            actions.append(d)
        return actions
    raise ValueError("알 수 없는 요청입니다.")


def _run(data):
    out = Console()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            result = _dispatch(json.loads(data))
            payload = json.dumps(dict(value=result, output=out.text), allow_nan=False)
            return json.dumps(dict(speed=0, turn=0, finish=False, log=payload))
        except BaseException as exc:
            frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == "policy.py"]
            line = exc.lineno if isinstance(exc, SyntaxError) else frames[-1].lineno if frames else getattr(exc, "line", 0)
            detail = "".join(traceback.format_exception_only(type(exc), exc))
            return json.dumps(dict(error=("".join(traceback.format_list(frames[-4:])) + detail)[-2000:],
                                   line=line, log=out.text))
