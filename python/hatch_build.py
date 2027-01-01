"""Builds the native library with Blood and puts it inside the package."""

from __future__ import annotations

import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

from hatchling.builders.hooks.plugin.interface import BuildHookInterface


class NativeLibrary(BuildHookInterface):
    def initialize(self, version: str, build_data: dict[str, Any]) -> None:
        machine = platform.machine().lower()
        environment = dict(os.environ)
        # By default Blood builds for recent processors: on x86-64, those with AVX2.
        environment.setdefault("BLOOD_CPU", "generic")
        if sys.platform == "darwin" and machine == "arm64":
            # Blood does not build for an older macOS than 15.
            name, tag = "_elk.dylib", "macosx_15_0_arm64"
        elif sys.platform == "linux":
            # auditwheel replaces this tag with that of the oldest glibc that works.
            name, tag = "_elk.so", f"linux_{machine}"
        else:
            sys.exit(f"elk-blood does not support {sys.platform} on {machine} yet")

        blood = shutil.which("blood")
        if blood is None:
            sys.exit("Building elk-blood needs Blood: see https://blood-lang.org")
        package = Path(self.root, "src", "elk_blood")
        command = [blood, "build", "elk.python", "--emit", "cdylib", "--release"]
        subprocess.run(
            [*command, "-o", str(package / name)],
            cwd=Path(self.root).parent,
            env=environment,
            check=True,
        )
        (package / name).chmod(0o755)

        build_data["artifacts"].append(f"src/elk_blood/{name}")
        build_data["pure_python"] = False
        build_data["tag"] = f"py3-none-{tag}"
