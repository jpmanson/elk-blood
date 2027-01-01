# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before `1.0.0`, a new minor version, such as `0.2.0`, can change the
public API, and a patch version, such as `0.1.1`, cannot. Each version says which ELK it follows, because a newer ELK can lay out
the same graph differently.

## 0.2.0 - 2027-01-01

It still follows ELK 0.12.2 and needs Blood 0.0.28. The layouts are the same, and nothing in the public API was removed.

- **Python:** the `elk-blood` package for PyPI, with wheels for Linux (x86-64 and ARM) and macOS 15 or later (Apple silicon).
- **SVG:** `layout.to_svg()` and `elk.layout_svg` draw a layout as a standalone document. `elk.SvgStyle` sets the colors, sizes
  and edges, with `to_svg_with` and `layout_svg_with`.
- **Command line:** `--svg` prints that document instead of JSON.
- **Demo:** a [page](https://jpmanson.github.io/elk-blood/) that runs elk-blood in the browser.

## 0.1.1 - 2027-01-01

No changes in the code.

- The library declares that it needs no capabilities.
- The license file is the standard text of the EPL-2.0, so that GitHub and package indexes recognize it. The license is the same.

## 0.1.0 - 2027-01-01

The first version. It follows ELK 0.12.2 and needs Blood 0.0.28.

- **Algorithms:** `layered`, `mrtree`, `radial`, `force`, `stress`, `rectpacking`, `box`, `disco`, `sporeOverlap`,
  `sporeCompaction`, `fixed` and `random`.
- **Blood API:** build an `elk.Graph`, and read positions, sizes and routes from its `elk.Layout`.
- **JSON:** `elk.layout_json` reads and writes the format of elkjs.
- **Command line:** the `elk.cli` package lays out JSON from standard input.

The known differences from ELK are in [docs/differences.md](docs/differences.md).
