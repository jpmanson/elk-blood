"""Automatic graph layout: the Eclipse Layout Kernel as a native library."""

from __future__ import annotations

import json
from collections.abc import Mapping
from importlib.metadata import version as _version
from typing import Any

from . import _native
from ._errors import ElkError, InvalidGraphError, InvalidJsonError, UnsupportedError

__version__ = _version("elk-blood")

__all__ = [
    "ElkError",
    "InvalidGraphError",
    "InvalidJsonError",
    "UnsupportedError",
    "edge_sample",
    "layout",
    "layout_json",
    "layout_svg",
    "layout_trace",
    "lerp",
]


def layout(graph: Mapping[str, Any]) -> dict[str, Any]:
    """Lay out a graph in the ELK JSON format.

    Returns a new dictionary: the same graph, with positions, sizes and routes filled
    in. ``graph`` does not change.
    """
    return json.loads(_native.layout(_encode(graph)))


def layout_json(text: str | bytes) -> str:
    """Lay out a graph given as ELK JSON text, and return it as JSON text."""
    return _native.layout(_encode(text)).decode()


def layout_svg(graph: Mapping[str, Any] | str | bytes, *, animate: bool = False) -> str:
    """Lay out a graph, as a dictionary or as ELK JSON text, and draw it as an SVG.

    Pass ``animate=True`` to include a lightweight CSS edge-flow animation.
    """
    return _native.layout_svg(_encode(graph), animate=animate).decode()


def layout_trace(graph: Mapping[str, Any] | str | bytes, *, max_frames: int = 24) -> list[dict[str, Any]]:
    """Lay out a graph and return up to ``max_frames`` convergence frames as ELK JSON dicts.

    For ``force`` and ``stress``, returns real intermediate iterations from initial state to
    final convergence. For non-iterative algorithms, returns a single-element list.
    """
    return json.loads(_native.layout_trace(_encode(graph), max_frames=max_frames))


def lerp(
    from_graph: Mapping[str, Any] | str | bytes,
    to_graph: Mapping[str, Any] | str | bytes,
    t: float,
) -> dict[str, Any]:
    """Smoothly interpolate between two laid-out ELK JSON graphs at ``t`` in ``[0.0, 1.0]``."""
    return json.loads(_native.lerp(_encode(from_graph), _encode(to_graph), t))


def edge_sample(
    graph: Mapping[str, Any] | str | bytes,
    edge_id: str,
    u: float,
) -> dict[str, Any] | None:
    """Sample a point, unit tangent and total length along ``edge_id`` at ``u`` in ``[0.0, 1.0]``.

    Returns ``{"point": {"x": ..., "y": ...}, "tangent": {"x": ..., "y": ...}, "length": ...}``,
    or ``None`` if the edge has no routed points.
    """
    return json.loads(_native.edge_sample(_encode(graph), edge_id.encode(), u))


def _encode(graph: Mapping[str, Any] | str | bytes) -> bytes:
    if isinstance(graph, bytes):
        return graph
    if not isinstance(graph, str):
        graph = json.dumps(graph, ensure_ascii=False, allow_nan=False)
    return graph.encode()
