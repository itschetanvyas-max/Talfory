"""
Python reference implementation of the baseline mobility scoring engine.

Mirrors src/engine/baseline.ts exactly (same JSON config, same input/output
contract). test_parity.py checks both produce identical results, so a data
science team can build and backtest a machine-learning model in Python and
swap it in behind the same contract.

This is a transparent rules-based baseline, NOT a validated ML model.
"""
from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path
from typing import Any

CONFIG_PATH = Path(__file__).resolve().parent.parent / "src" / "engine" / "config" / "baseline-v1.json"
DAYS_PER_MONTH = 30.4375

ALLOWED_TOP = {"as_of", "professional", "experience", "company", "company_signals"}
ALLOWED_PROFESSIONAL = {"id", "job_function", "current_role_start"}
ALLOWED_EXPERIENCE = {"company_id", "company_name", "title", "seniority", "start_date", "end_date", "is_current"}

SIGNAL_LABELS = {
    "layoff": "Layoffs announced",
    "restructuring": "Restructuring",
    "acquisition": "Acquisition",
    "merger": "Merger",
    "funding": "Funding event",
    "leadership_change": "Leadership transition",
    "performance_change": "Business performance change",
    "headcount_change": "Headcount change",
    "department_change": "Departmental restructure",
    "team_expansion": "Team expansion",
    "team_contraction": "Team contraction",
    "workforce_announcement": "Workforce announcement",
    "industry_development": "Industry development",
}


class DisallowedFeatureError(ValueError):
    pass


def load_config() -> dict[str, Any]:
    return json.loads(CONFIG_PATH.read_text())


def round_to(value: float, decimals: int = 0) -> float:
    """Round half away from zero (matches the TypeScript engine; Python's round() is banker's rounding)."""
    f = 10**decimals
    v = value * f
    r = -math.floor(-v + 0.5) if v < 0 else math.floor(v + 0.5)
    return r / f


def clamp(v: float, lo: float, hi: float) -> float:
    return min(hi, max(lo, v))


def days_between(a: str, b: str) -> int:
    return (date.fromisoformat(b[:10]) - date.fromisoformat(a[:10])).days


def _check(obj: dict | None, allowed: set[str], where: str) -> None:
    if not obj:
        return
    for key in obj:
        if key not in allowed:
            raise DisallowedFeatureError(f'Field "{key}" is not permitted in {where}.')


def assert_allowed_input(inp: dict) -> None:
    _check(inp, ALLOWED_TOP, "engine input")
    _check(inp.get("professional"), ALLOWED_PROFESSIONAL, "professional")
    for e in inp.get("experience") or []:
        _check(e, ALLOWED_EXPERIENCE, "experience")


def _fmt_years(months: float) -> str:
    return f"{round_to(months / 12, 1):.1f} years"


def _num(x: float) -> float | int:
    """Return ints for whole numbers so JSON output matches JavaScript."""
    return int(x) if float(x).is_integer() else x


def score_professional(inp: dict, config: dict | None = None) -> dict:
    config = config or load_config()
    assert_allowed_input(inp)
    as_of = inp["as_of"]
    evidence: list[dict] = []
    missing: list[str] = []
    urgent_positive = 0.0
    company = inp.get("company")
    prof = inp["professional"]

    # 1. Company events & workforce signals
    if not company:
        missing.append("Current employer not recorded.")
    in_window = [s for s in inp["company_signals"] if 0 <= days_between(s["detected_at"], as_of) <= config["lookback_days"]]
    if company and not in_window:
        missing.append("No company signals detected for the current employer in the last 12 months.")

    tw, dm, cf, fr = (
        config["signal_type_weights"],
        config["direction_multipliers"],
        config["evidence_confidence_factors"],
        config["function_relevance"],
    )
    for s in in_window:
        age = days_between(s["detected_at"], as_of)
        recency = math.pow(0.5, age / config["recency_half_life_days"])
        funcs = s.get("affected_functions")
        if not funcs:
            relevance = fr["company_wide"]
        elif prof["job_function"] in funcs:
            relevance = fr["matched"]
        else:
            relevance = fr["other_function"]
        weight = tw.get(s["signal_type"], 0)
        mult = dm.get(s["direction"], 1) if weight >= 0 else 1
        contribution = round_to(weight * mult * s["magnitude"] * recency * relevance * cf.get(s["evidence_confidence"], 0.5), 2)
        if abs(contribution) < 0.05:
            continue
        if contribution > 0 and age <= config["windows"]["urgent_signal_days"]:
            urgent_positive += contribution
        evidence.append({
            "category": s["category"],
            "evidence_type": "observed",
            "company_signal_id": s["id"],
            "label": SIGNAL_LABELS.get(s["signal_type"], s["signal_type"]),
            "evidence_summary": s["title"],
            "source_name": s["source_name"],
            "detected_at": s["detected_at"],
            "relevance": round_to(relevance * recency, 2),
            "contribution": contribution,
            "evidence_confidence": s["evidence_confidence"],
        })

    # 2. Career patterns
    cc = config["career"]
    exp = inp["experience"]
    current = next((e for e in exp if e["is_current"]), None)
    current_company_id = (company or {}).get("id") or (current or {}).get("company_id")
    at_current = [e for e in exp if current_company_id and e["company_id"] == current_company_id]
    if at_current:
        employer_start = sorted(e["start_date"] for e in at_current)[0]
    else:
        employer_start = prof.get("current_role_start") or (current or {}).get("start_date")
    role_start = prof.get("current_role_start") or (current or {}).get("start_date")

    prior: dict[str, float] = {}
    for e in exp:
        if e["is_current"] or not e["end_date"]:
            continue
        if current_company_id and e["company_id"] == current_company_id:
            continue
        key = e["company_id"] or e["company_name"]
        prior[key] = prior.get(key, 0) + days_between(e["start_date"], e["end_date"]) / DAYS_PER_MONTH

    if not employer_start:
        missing.append("Start date at current employer not recorded, so tenure was not assessed.")
    else:
        tenure = days_between(employer_start, as_of) / DAYS_PER_MONTH
        if tenure < cc["early_tenure_months"]:
            evidence.append({
                "category": "career_pattern",
                "evidence_type": "derived",
                "company_signal_id": None,
                "label": "Early tenure",
                "evidence_summary": f"Joined current employer {_num(round_to(tenure, 0))} months ago; early tenure is associated with lower mobility in this baseline.",
                "source_name": "Career history (recorded)",
                "detected_at": employer_start,
                "relevance": 1,
                "contribution": cc["early_tenure_points"],
                "evidence_confidence": "medium",
            })
        elif len(prior) >= cc["min_prior_roles_for_tenure"]:
            avg_prior = sum(prior.values()) / len(prior)
            ratio = tenure / avg_prior if avg_prior > 0 else 0
            t = clamp((ratio - cc["tenure_ratio_start"]) / cc["tenure_ratio_span"], 0, 1)
            contribution = round_to(cc["tenure_weight"] * t, 2)
            if contribution >= 0.05:
                evidence.append({
                    "category": "career_pattern",
                    "evidence_type": "derived",
                    "company_signal_id": None,
                    "label": "Tenure pattern",
                    "evidence_summary": f"{_fmt_years(tenure)} at current employer vs. an average of {_fmt_years(avg_prior)} at {len(prior)} previous employers ({round_to(ratio, 1):.1f}× usual tenure).",
                    "source_name": "Career history (recorded)",
                    "detected_at": None,
                    "relevance": round_to(t, 2),
                    "contribution": contribution,
                    "evidence_confidence": "high" if len(prior) >= 3 else "medium",
                })
        else:
            missing.append("Fewer than two previous employers recorded, so the tenure pattern was not assessed.")

    if role_start and employer_start and days_between(employer_start, as_of) / DAYS_PER_MONTH >= cc["early_tenure_months"]:
        months_in_role = days_between(role_start, as_of) / DAYS_PER_MONTH
        t = clamp((months_in_role - cc["promotion_gap_start_months"]) / cc["promotion_gap_span_months"], 0, 1)
        contribution = round_to(cc["promotion_gap_weight"] * t, 2)
        if contribution >= 0.05:
            evidence.append({
                "category": "career_pattern",
                "evidence_type": "derived",
                "company_signal_id": None,
                "label": "Time since last role change",
                "evidence_summary": f"{_fmt_years(months_in_role)} in current role without a recorded title change.",
                "source_name": "Career history (recorded)",
                "detected_at": role_start,
                "relevance": round_to(t, 2),
                "contribution": contribution,
                "evidence_confidence": "medium",
            })

    # 3. Workforce trend
    wf = config["workforce"]
    hc = (company or {}).get("headcount_change_12m_pct")
    if company and hc is None:
        missing.append("Company headcount trend not available.")
    elif company and hc is not None:
        if hc <= wf["contraction_threshold_pct"]:
            t = clamp(hc / wf["contraction_full_pct"], 0, 1)
            evidence.append({
                "category": "workforce",
                "evidence_type": "derived",
                "company_signal_id": None,
                "label": "Headcount contraction",
                "evidence_summary": f"{company['name']} headcount changed {_num(hc)}% over 12 months.",
                "source_name": "Company workforce data",
                "detected_at": None,
                "relevance": round_to(t, 2),
                "contribution": round_to(wf["contraction_weight"] * t, 2),
                "evidence_confidence": "medium",
            })
        elif hc >= wf["growth_threshold_pct"]:
            evidence.append({
                "category": "workforce",
                "evidence_type": "derived",
                "company_signal_id": None,
                "label": "Headcount growth",
                "evidence_summary": f"{company['name']} headcount grew {_num(hc)}% over 12 months; growth is associated with lower mobility in this baseline.",
                "source_name": "Company workforce data",
                "detected_at": None,
                "relevance": 1,
                "contribution": wf["growth_points"],
                "evidence_confidence": "medium",
            })

    # 4. Recruitment outcomes (not yet available in v1)
    missing.append("No recruitment outcome data recorded yet, so historical response patterns are not used.")

    # Score
    total = sum(e["contribution"] for e in evidence)
    raw = max(config["min_raw_points"], config["base_points"] + total)
    score = clamp(round_to(100 * (1 - math.exp(-raw / config["saturation_points"]))), 0, 100)
    band = "high" if score >= config["bands"]["high"] else "emerging" if score >= config["bands"]["emerging"] else "low"

    # Forecast windows
    w = config["windows"]
    positive_total = sum(e["contribution"] for e in evidence if e["contribution"] > 0)
    urgency = urgent_positive / positive_total if positive_total > 0 else 0
    o90 = round_to(score * w["max_outlook_share"])
    o60 = round_to(o90 * (w["share_60_base"] + w["share_60_urgency"] * urgency))
    o30 = round_to(o90 * (w["share_30_base"] + w["share_30_urgency"] * urgency))
    th = w["window_threshold"]
    window = "30" if o30 >= th else "60" if o60 >= th else "90" if o90 >= th else "beyond_90"

    # Confidence
    c = config["confidence"]
    meaningful = [e for e in evidence if abs(e["contribution"]) >= 0.5]
    coverage = min(1, len(meaningful) / c["coverage_saturation"])
    diversity = min(1, len({e["category"] for e in meaningful}) / c["diversity_saturation"])
    dated = [days_between(e["detected_at"], as_of) for e in meaningful if e["detected_at"]]
    freshness_days = min(dated) if dated else None
    freshness = 0 if freshness_days is None else clamp(
        1 - (freshness_days - c["freshness_full_days"]) / (c["freshness_zero_days"] - c["freshness_full_days"]), 0, 1
    )
    quality = sum(cf.get(e["evidence_confidence"], 0.5) for e in meaningful) / len(meaningful) if meaningful else 0
    conf_score = round_to(clamp(
        c["coverage_weight"] * coverage
        + c["diversity_weight"] * diversity
        + c["freshness_weight"] * freshness
        + c["evidence_quality_weight"] * quality
        - c["missing_info_penalty"] * len(missing),
        0, 1,
    ), 2)
    confidence = "high" if conf_score >= c["high_threshold"] else "medium" if conf_score >= c["medium_threshold"] else "low"

    # Explanation (stable sort, like Array.prototype.sort)
    evidence.sort(key=lambda e: -e["contribution"])
    top = [e for e in evidence if e["contribution"] > 0][:3]
    band_text = {"high": "elevated", "emerging": "emerging", "low": "low"}[band]
    s = _num(score)
    if top:
        explanation = f"Estimated mobility likelihood is {band_text} ({s}/100). Main contributing factors: {'; '.join(e['label'].lower() for e in top)}."
    else:
        explanation = f"Estimated mobility likelihood is {band_text} ({s}/100). Limited supporting evidence was found."
    explanation += " This is a baseline rules estimate, not a confirmed intention to change employer."

    return {
        "model_version": config["model_version"],
        "as_of": as_of,
        "raw_points": _num(round_to(raw, 2)),
        "score": _num(score),
        "likelihood_band": band,
        "outlook_30": _num(o30),
        "outlook_60": _num(o60),
        "outlook_90": _num(o90),
        "forecast_window": window,
        "confidence": confidence,
        "confidence_score": _num(conf_score),
        "explanation": explanation,
        "data_freshness_days": freshness_days,
        "missing_information": missing,
        "evidence": [{k: (_num(v) if isinstance(v, float) else v) for k, v in e.items()} for e in evidence],
    }
