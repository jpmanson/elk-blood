"""Calls to the native library, which python/native/src/python.blood describes."""

from __future__ import annotations

import ctypes
import sys
from pathlib import Path
from typing import Any

from ._errors import ElkError, InvalidGraphError, InvalidJsonError, UnsupportedError

_ERRORS = {1: InvalidJsonError, 2: InvalidGraphError, 3: UnsupportedError}

_NAME = "_elk.dylib" if sys.platform == "darwin" else "_elk.so"
# CDLL releases the GIL during each call, so several threads can lay out at once.
_library = ctypes.CDLL(str(Path(__file__).with_name(_NAME)))

for _function in (
    _library.elk_python_layout,
    _library.elk_python_layout_svg,
    _library.elk_python_layout_svg_animated,
):
    _function.argtypes = [
        ctypes.c_char_p,
        ctypes.c_size_t,
        ctypes.c_void_p,
        ctypes.c_size_t,
    ]
    _function.restype = ctypes.c_uint64

_library.elk_python_layout_trace.argtypes = [
    ctypes.c_char_p,
    ctypes.c_size_t,
    ctypes.c_uint64,
    ctypes.c_void_p,
    ctypes.c_size_t,
]
_library.elk_python_layout_trace.restype = ctypes.c_uint64

for _function in (_library.elk_python_lerp, _library.elk_python_edge_sample):
    _function.argtypes = [
        ctypes.c_char_p,
        ctypes.c_size_t,
        ctypes.c_char_p,
        ctypes.c_size_t,
        ctypes.c_double,
        ctypes.c_void_p,
        ctypes.c_size_t,
    ]
    _function.restype = ctypes.c_uint64

_library.blood_last_trap_msg.argtypes = []
_library.blood_last_trap_msg.restype = ctypes.c_char_p


def layout(graph: bytes) -> bytes:
    return _call(_library.elk_python_layout, graph)


def layout_svg(graph: bytes, *, animate: bool = False) -> bytes:
    if animate:
        return _call(_library.elk_python_layout_svg_animated, graph)
    return _call(_library.elk_python_layout_svg, graph)


def layout_trace(graph: bytes, max_frames: int) -> bytes:
    frames = max(1, int(max_frames))
    return _call(_library.elk_python_layout_trace, graph, frames, copies=min(frames, 8))


def lerp(from_graph: bytes, to_graph: bytes, t: float) -> bytes:
    return _call(_library.elk_python_lerp, from_graph, to_graph, float(t))


def edge_sample(graph: bytes, edge_id: bytes, u: float) -> bytes:
    return _call(_library.elk_python_edge_sample, graph, edge_id, float(u))


def _call(function: Any, *values: bytes | float, copies: int = 1) -> bytes:
    """Call ``function`` with ``values``, where bytes go with their length.

    ``copies`` is about how many times the graph is in the result.
    """
    arguments: list[bytes | float] = []
    for value in values:
        arguments.append(value)
        if isinstance(value, bytes):
            arguments.append(len(value))
    size = copies * _first_size(sum(len(v) for v in values if isinstance(v, bytes)))
    while True:
        out = ctypes.create_string_buffer(size)
        length = function(*arguments, out, size)
        if length == 0:
            message = _library.blood_last_trap_msg() or b"unknown"
            raise ElkError(f"Internal error: {message.decode(errors='replace')}")
        if length <= size:
            break
        size = length
    result = ctypes.string_at(ctypes.addressof(out) + 1, length - 1)
    code = out[0][0]
    if code:
        raise _ERRORS[code](result.decode())
    return result


def _first_size(length: int) -> int:
    """Enough for nearly every result. If not, the library says how much it needs."""
    return 16384 + 8 * length
