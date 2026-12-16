"""Package the source dependencies used by the local Gymnasium driver."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

root = Path(__file__).resolve().parents[1]
files = [
    "research/CONTROL.md", "research/check_env.py", "research/requirements.txt", "research/bridge.mjs",
    "research/robolab_env.py", "research/train_control.py", "src/control/torch.json",
    "src/control/engine.ts", "src/drive/physics.ts", "src/builder/frame.ts",
    "src/platform/delivery.ts", "src/platform/project.ts", "src/program/motion.ts",
    "src/training/arena.ts", "src/training/navigation.ts", "src/training/study.ts",
    "src/training/learn.ts", "src/training/validation.ts",
]
out = root / "src/control/kit.zip"
with ZipFile(out, "w") as z:
    for name in files:
        z.writestr(ZipInfo("RoboLab-ML/" + name), (root / name).read_bytes(), compress_type=ZIP_DEFLATED)
    z.writestr(ZipInfo("RoboLab-ML/package.json"), '{"type":"module"}')
with ZipFile(out) as z:
    if z.testzip():
        raise RuntimeError("Invalid ML kit")
