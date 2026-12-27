#!/usr/bin/env python3
"""Install an optional CPU voice model outside the app. Python 3.12+, uv."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
from urllib.request import urlopen

MODEL = "sherpa-onnx-zipvoice-distill-int8-zh-en-emilia"
UPSTREAM = "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
FILES = {
    f"tts-models/{MODEL}.tar.bz2": "77219c8b40f4ee8d73a7f902305ff6c1128ef9b54461c41b4ca6ed890b6c2803",
    "vocoder-models/vocos_24khz.onnx": "bcb3b970e384161c4d634f0bb9e999ff1c471b34c9bc0b1049a5014065ed3cc0",
    "tts-models/lexicon-en-us.txt": "8b67ae549a465eee78f92ecb74644ad90c3c58ce65f19c68baf85878a10ef73a",
}
CREDIT = """ZipVoice-Distill (Emilia, INT8) by k2-fsa contributors. CC-BY-NC.
Non-commercial use only. See https://huggingface.co/k2-fsa/ZipVoice#4-license
Runtime and model conversion: https://github.com/k2-fsa/sherpa-onnx
Vocos: https://github.com/gemelo-ai/vocos
"""


def fetch_models(directory):
    # Verify each asset before use. Never extract sample voices or archive paths.
    with tempfile.TemporaryDirectory() as scratch:
        for name, digest in FILES.items():
            asset = Path(scratch) / Path(name).name
            with urlopen(UPSTREAM + name, timeout=120) as source, asset.open("xb") as target:
                shutil.copyfileobj(source, target)
            with asset.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                    raise ValueError(f"Checksum mismatch for {name}")
            if asset.suffix != ".bz2":
                shutil.copyfile(asset, directory / asset.name)
                continue
            with tarfile.open(asset, "r:bz2") as tar:
                for member in ("encoder.int8.onnx", "decoder.int8.onnx", "tokens.txt", "lexicon.txt"):
                    entry = tar.getmember(f"{MODEL}/{member}")
                    if not entry.isfile():
                        raise ValueError(f"Invalid model file {member}")
                    with tar.extractfile(entry) as src, (directory / member).open("xb") as dst:
                        shutil.copyfileobj(src, dst)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=Path.home() / ".local/share/slides-helper/zipvoice")
    parser.add_argument("--accept-noncommercial", action="store_true",
                        help="I accept the CC-BY-NC model terms for non-commercial use only")
    args = parser.parse_args()
    if not args.accept_noncommercial:
        parser.error(CREDIT + "For non-commercial use, add --accept-noncommercial.")
    if sys.version_info < (3, 12) or not shutil.which("uv"):
        parser.error("Python 3.12 or newer and uv are required.")
    directory = args.dir.expanduser().resolve()
    if directory.exists():
        parser.error("Choose a new --dir. Existing installations and files are left untouched.")
    print(CREDIT)
    directory.mkdir(mode=0o700, parents=True)
    try:
        fetch_models(directory)
        venv = directory / "venv"
        python = venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        subprocess.run(["uv", "venv", "--no-project", "--python", sys.executable, str(venv)], check=True)
        subprocess.run(["uv", "pip", "install", "--python", str(python), "--only-binary=:all:",
                        "numpy==2.5.5", "sherpa-onnx==2.0.4", "sherpa-onnx-core==2.0.4",
                        "opencc-python-reimplemented==0.1.7"], check=True)
        runner = Path(__file__).resolve().with_name("zipvoice.py")
        subprocess.run([python, "-IB", runner, "--check"], cwd=directory, timeout=60, check=True)
        (directory / "NOTICE.txt").write_text(CREDIT, encoding="utf-8")
    except BaseException:
        shutil.rmtree(directory)
        raise
    print("Set SLIDES_ZIPVOICE_DIR to", directory)


if __name__ == "__main__":
    main()
