"""Checks the Python engine reproduces the TypeScript engine exactly.

Fixtures are written by `npm run seed` (TypeScript engine outputs).
Run with:  python3 -m pytest engine-py
"""
import json
from pathlib import Path

import pytest

from baseline import DisallowedFeatureError, round_to, score_professional

CASES = json.loads((Path(__file__).parent / "fixtures" / "parity_cases.json").read_text())


def _approx(a, b):
    if isinstance(a, dict):
        assert a.keys() == b.keys()
        for k in a:
            _approx(a[k], b[k])
    elif isinstance(a, list):
        assert len(a) == len(b)
        for x, y in zip(a, b):
            _approx(x, y)
    elif isinstance(a, float) or isinstance(b, float):
        assert a == pytest.approx(b, abs=1e-9)
    else:
        assert a == b


@pytest.mark.parametrize("case", CASES, ids=[c["input"]["professional"]["id"][:8] for c in CASES])
def test_matches_typescript(case):
    _approx(score_professional(case["input"]), case["expected"])


def test_there_are_enough_cases():
    assert len(CASES) >= 20


def test_rounding_is_half_away_from_zero():
    assert round_to(2.5) == 3
    assert round_to(-2.5) == -3


def test_blocks_sensitive_fields():
    inp = dict(CASES[0]["input"])
    inp["professional"] = {**inp["professional"], "age": 41}
    with pytest.raises(DisallowedFeatureError):
        score_professional(inp)
