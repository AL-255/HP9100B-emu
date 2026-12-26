"""Compile the freestanding WebAssembly modules. No generated source is shipped."""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

if __package__:
    from . import generate_rom, generate_charts
else:
    import generate_rom, generate_charts


HERE = Path(__file__).resolve().parent
DIST = HERE.parent / "dist"


def compile_module(name, tables, *sources, output_dir=DIST):
    with TemporaryDirectory() as directory:
        tables(Path(directory))
        subprocess.run([
            sys.executable, "-m", "ziglang", "cc", "-target", "wasm32-freestanding",
            "-std=c11", "-O3", "-flto", "-mbulk-memory", "-fno-builtin", "-nostdlib",
            "-Wl,--no-entry", "-Wl,--strip-all", "-I.", "-I", directory,
            "runtime.c", *sources, "-o", output_dir / f"{name}.wasm",
        ], cwd=HERE, check=True)


if __name__ == "__main__":
    compile_module("simulator", generate_rom.generate, "machine.c", "controller.c")
    compile_module("renderer", generate_charts.generate, "sheet.c", "travel.c", "renderer.c")
