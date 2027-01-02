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
    fn = _library.elk_python_layout_svg_animated if animate else _library.elk_python_layout_svg
    return _call(fn, graph)


def layout_trace(graph: bytes, max_frames: int = 24) -> bytes:
    cap = max(1, int(max_frames))
    size = _first_size(graph) * min(cap, 8)
    while True:
        out = ctypes.create_string_buffer(size)
        length = _library.elk_python_layout_trace(graph, len(graph), cap, out, size)
        if length == 0:
            message = _library.blood_last_trap_msg() or b"unknown"
            raise ElkError(f"Internal error: {message.decode(errors='replace')}")
        if length <= size:
            break
        size = length
    return _decode_outcome(out, length)


def lerp(from_graph: bytes, to_graph: bytes, t: float) -> bytes:
    return _call_pair(_library.elk_python_lerp, from_graph, to_graph, float(t))


def edge_sample(graph: bytes, edge_id: bytes, u: float) -> bytes:
    return _call_pair(_library.elk_python_edge_sample, graph, edge_id, float(u))


def _call(function: Any, graph: bytes) -> bytes:
    size = _first_size(graph)
    while True:
        out = ctypes.create_string_buffer(size)
        length = function(graph, len(graph), out, size)
        if length == 0:
            message = _library.blood_last_trap_msg() or b"unknown"
            raise ElkError(f"Internal error: {message.decode(errors='replace')}")
        if length <= size:
            break
        size = length
    return _decode_outcome(out, length)


def _call_pair(function: Any, a: bytes, b: bytes, scalar: float) -> bytes:
    size = _first_size(a) + len(b) * 8
    while True:
        out = ctypes.create_string_buffer(size)
        length = function(a, len(a), b, len(b), scalar, out, size)
        if length == 0:
            message = _library.blood_last_trap_msg() or b"unknown"
            raise ElkError(f"Internal error: {message.decode(errors='replace')}")
        if length <= size:
            break
        size = length
    return _decode_outcome(out, length)


def _decode_outcome(out: Any, length: int) -> bytes:
    result = ctypes.string_at(ctypes.addressof(out) + 1, length - 1)
    code = out[0][0]
    if code:
        raise _ERRORS[code](result.decode())
    return result


def _first_size(graph: bytes) -> int:
    """Enough for nearly every result. If not, the library says how much it needs."""
    return 16384 + 8 * len(graph)
