from __future__ import annotations

import copy
import json
import math
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.etree import ElementTree

import pytest

import elk_blood

EXAMPLES = sorted(Path(__file__).parents[2].joinpath("examples").glob("*.json"))
# The command-line program, to check that both give the same results.
ELK = os.environ.get("ELK_CLI")

GRAPH = {
    "id": "root",
    "children": [
        {"id": "a", "width": 60, "height": 30},
        {"id": "b", "width": 60, "height": 30},
    ],
    "edges": [{"id": "a-b", "sources": ["a"], "targets": ["b"]}],
}


def assert_same(a, b, path="$"):
    """Equal but for the last digits of the numbers, which depend on the processor."""
    if isinstance(a, dict) and isinstance(b, dict):
        assert a.keys() == b.keys(), path
        for key in a:
            assert_same(a[key], b[key], f"{path}.{key}")
    elif isinstance(a, list) and isinstance(b, list):
        assert len(a) == len(b), path
        for i, (x, y) in enumerate(zip(a, b)):
            assert_same(x, y, f"{path}[{i}]")
    elif isinstance(a, float) or isinstance(b, float):
        assert math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9), path
    else:
        assert a == b, path


def chain(count):
    return {
        "id": "root",
        "children": [{"id": f"n{i}", "width": 30, "height": 30} for i in range(count)],
        "edges": [
            {"id": f"e{i}", "sources": [f"n{i}"], "targets": [f"n{i + 1}"]}
            for i in range(count - 1)
        ],
    }


def test_layout():
    graph = copy.deepcopy(GRAPH)
    result = elk_blood.layout(graph)
    a, b = result["children"]
    assert (a["x"], a["y"], b["x"], b["y"]) == (12, 12, 92, 12)
    section = result["edges"][0]["sections"][0]
    assert section["startPoint"] == {"x": 72, "y": 27}
    assert section["endPoint"] == {"x": 92, "y": 27}
    assert graph == GRAPH


def test_layout_json():
    text = json.dumps(GRAPH)
    expected = elk_blood.layout(GRAPH)
    assert json.loads(elk_blood.layout_json(text)) == expected
    assert json.loads(elk_blood.layout_json(text.encode())) == expected


def test_layout_svg():
    svg = elk_blood.layout_svg(GRAPH)
    assert ElementTree.fromstring(svg).tag == "{http://www.w3.org/2000/svg}svg"
    assert elk_blood.layout_svg(json.dumps(GRAPH)) == svg


def test_keeps_other_fields():
    result = elk_blood.layout({**GRAPH, "title": "Diseño 🩸", "error": "mine"})
    assert result["title"] == "Diseño 🩸"
    assert result["error"] == "mine"


@pytest.mark.parametrize("call", [elk_blood.layout_json, elk_blood.layout_svg])
@pytest.mark.parametrize("text", ["", "{", b"\xff"])
def test_invalid_json(call, text):
    with pytest.raises(elk_blood.InvalidJsonError):
        call(text)


def test_invalid_graph():
    edge = {"id": "e", "sources": ["a"], "targets": ["missing"]}
    with pytest.raises(elk_blood.InvalidGraphError, match="missing"):
        elk_blood.layout({**GRAPH, "edges": [edge]})


def test_unsupported():
    options = {"algorithm": "vertiflex"}
    with pytest.raises(elk_blood.ElkError, match="vertiflex"):
        elk_blood.layout({**GRAPH, "layoutOptions": options})


def test_not_a_number():
    with pytest.raises(ValueError):
        elk_blood.layout({"id": "root", "width": math.nan})


@pytest.mark.parametrize("size", [1, 100])
def test_result_larger_than_the_first_buffer(monkeypatch, size):
    expected = elk_blood.layout(GRAPH)
    monkeypatch.setattr(elk_blood._native, "_first_size", lambda graph: size)
    assert elk_blood.layout(GRAPH) == expected


def test_threads():
    expected = elk_blood.layout(chain(50))
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(elk_blood.layout, [chain(50)] * 64))
    assert all(result == expected for result in results)


@pytest.mark.parametrize("path", EXAMPLES, ids=lambda path: path.stem)
def test_examples(path):
    graph = json.loads(path.read_text(encoding="utf-8"))
    result = elk_blood.layout(graph)
    assert all("x" in node and "y" in node for node in result["children"])
    if ELK:
        with path.open() as file:
            output = subprocess.run([ELK], stdin=file, capture_output=True, check=True)
        assert_same(result, json.loads(output.stdout))


def test_layout_svg_animated():
    svg = elk_blood.layout_svg(GRAPH, animate=True)
    assert ElementTree.fromstring(svg).tag == "{http://www.w3.org/2000/svg}svg"
    assert "@keyframes elk-flow" in svg


def test_layout_trace():
    force_graph = {
        "id": "root",
        "layoutOptions": {"algorithm": "force"},
        "children": [
            {"id": "a", "width": 40, "height": 30},
            {"id": "b", "width": 40, "height": 30},
            {"id": "c", "width": 40, "height": 30},
        ],
        "edges": [
            {"id": "ab", "sources": ["a"], "targets": ["b"]},
            {"id": "bc", "sources": ["b"], "targets": ["c"]},
        ],
    }
    frames = elk_blood.layout_trace(force_graph, max_frames=6)
    assert 2 <= len(frames) <= 6
    assert all("x" in n and "y" in n for n in frames[-1]["children"])
    assert frames[-1] == elk_blood.layout(force_graph)
    layered_frames = elk_blood.layout_trace(GRAPH, max_frames=6)
    assert len(layered_frames) == 4
    assert layered_frames[-1] == elk_blood.layout(GRAPH)
    box_graph = {**GRAPH, "layoutOptions": {"algorithm": "box"}}
    assert len(elk_blood.layout_trace(box_graph, max_frames=6)) == 1


def test_lerp_and_edge_sample():
    right = elk_blood.layout(GRAPH)
    down_graph = copy.deepcopy(GRAPH)
    down_graph["layoutOptions"] = {
        "elk.direction": "DOWN",
        "elk.edgeRouting": "SPLINES",
    }
    down = elk_blood.layout(down_graph)

    mid = elk_blood.lerp(right, down, 0.5)
    rb, db, mb = right["children"][1], down["children"][1], mid["children"][1]
    assert math.isclose(mb["x"], (rb["x"] + db["x"]) / 2, abs_tol=1e-3)
    assert math.isclose(mb["y"], (rb["y"] + db["y"]) / 2, abs_tol=1e-3)
    assert len(mid["edges"][0]["sections"][0].get("bendPoints", [])) == 23
    assert mid["layoutOptions"]["elk.edgeRouting"] == "POLYLINE"
    assert elk_blood.lerp(right, down, 1) == down

    sample = elk_blood.edge_sample(down, "a-b", 0.5)
    assert sample is not None
    assert sample["length"] > 10.0
    tx, ty = sample["tangent"]["x"], sample["tangent"]["y"]
    assert math.isclose(math.hypot(tx, ty), 1.0, abs_tol=1e-3)

    with pytest.raises(elk_blood.InvalidGraphError):
        elk_blood.edge_sample(down, "missing", 0.5)
    with pytest.raises(elk_blood.InvalidJsonError):
        elk_blood.lerp(right, "{", 0.5)


def test_edge_sample_with_a_number_as_id():
    graph = copy.deepcopy(GRAPH)
    graph["edges"][0]["id"] = 7
    laid = elk_blood.layout(graph)
    assert elk_blood.edge_sample(laid, 7, 0.5) is not None


def test_edge_sample_without_a_route():
    assert elk_blood.edge_sample(GRAPH, "a-b", 0.5) is None
