"""Create the web host archive and the downloadable offline lab."""
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
dist = root / "dist"


def pack(name, files, base, prefix=""):
    release = dist / name
    with ZipFile(release, "w", compression=ZIP_DEFLATED) as archive:
        for file in files:
            archive.write(file, prefix + file.relative_to(base).as_posix())
    with ZipFile(release) as archive:
        if archive.testzip() is not None:
            raise ValueError("Invalid archive")
        for entry in archive.namelist():
            if "unity" in entry.lower() or entry.endswith((".asmdef", ".cs")):
                raise ValueError(f"Unexpected native package file {entry}")
    print(release)


web = [dist / n for n in ("index.html", "bot.svg", "mark.svg", "NOTICE.txt", "rover.webp", "labs.webp")]
web.extend(sorted(file for file in (dist / "assets").rglob("*") if file.is_file()))
pack("RoboLab-Web-V14.zip", web, dist)
copyfile(root / "src/control/kit.zip", dist / "RoboLab-ML-V14.zip")
offline = (
    "docs/v14/studio.png", "docs/v14/release.md", "docs/v14/trials.csv", "research/CONTROL.md",
    "src/control/controller.py", "dist/RoboLab-ML-V14.zip",
    "docs/v13/studio.png", "docs/v13/release.md", "docs/v13/trials.csv", "docs/v13/pairs.csv",
    "src/policy/perceptron.py", "src/policy/q.py", "src/policy/explore.py",
    "docs/v12/results.png", "docs/v12/lesson.png", "docs/v12/release.md", "docs/v12/trials.csv",
    "docs/v11/results.png", "docs/v11/release.md", "docs/v11/trials.csv",
    "docs/v10/training.png", "docs/v10/release.md",
    "docs/v9/builder.png", "docs/v9/drawing.png", "docs/v9/release.md",
    "dist/RoboLab.html", "README.md", "docs/v7/home.png", "docs/v7/studio.png",
    "docs/v7/my-lab.png", "docs/v8/release.md", "docs/v8/code.png", "research/example.json", "research/delivery.py",
)
pack("RoboLab-V14.zip", [root / n for n in offline], root, "RoboLab-V14/")
