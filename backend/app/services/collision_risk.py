"""
Collision Risk Assessment & Encounter-Plane Geometry Module.

Scientific Integrity Principles:
1. A small closest-approach distance alone does not constitute a deterministic collision.
2. When formal object covariance matrices are unavailable (the typical case for public TLEs),
   ORBITRA computes and clearly labels a Geometric Proximity Screening Score (GSS) and Screening Priority.
3. An encounter-plane collision probability (2D B-plane Foster/Chan isotropic limit) is only computed
   when an explicit positional uncertainty assumption (1-sigma radial/in-track/cross-track) is stated,
   and is marked as an ASSUMED-COVARIANCE MODEL ESTIMATE rather than operational flight probability.
"""

import math
from typing import Any, Dict, Optional

from app.services.astrodynamics import (
    DEFAULT_DEBRIS_RADIUS_M,
    DEFAULT_SATELLITE_RADIUS_M,
)

DEFAULT_RISK_THRESHOLDS_KM = {
    "critical_km": 1.0,
    "high_km": 5.0,
    "moderate_km": 25.0,
}


def assess_conjunction_risk(
    miss_distance_km: float,
    rel_speed_km_s: float,
    tle_age_days: Optional[float] = None,
    has_covariance: bool = False,
    assumed_sigma_km: Optional[float] = None,
    thresholds_km: Optional[Dict[str, float]] = None,
    combined_radius_m: float = DEFAULT_SATELLITE_RADIUS_M + DEFAULT_DEBRIS_RADIUS_M,
) -> Dict[str, Any]:
    """
    Evaluate conjunction risk category, Geometric Proximity Screening Score (0-100),
    uncertainty/data-quality warnings, and optional B-plane Pc when covariance/sigma is specified.
    """
    th = thresholds_km or DEFAULT_RISK_THRESHOLDS_KM
    crit_km = float(th.get("critical_km", 1.0))
    high_km = float(th.get("high_km", 5.0))
    mod_km = float(th.get("moderate_km", 25.0))

    if miss_distance_km < crit_km:
        risk_level = "CRITICAL"
        score = min(100.0, 90.0 + (1.0 - miss_distance_km / max(crit_km, 1e-6)) * 10.0)
        action_required = "Immediate maneuver trade-space assessment recommended"
    elif miss_distance_km < high_km:
        risk_level = "HIGH"
        span = max(high_km - crit_km, 1e-6)
        score = 70.0 + ((high_km - miss_distance_km) / span) * 20.0
        action_required = "High-priority tracking; generate candidate avoidance delta-v plans"
    elif miss_distance_km < mod_km:
        risk_level = "MODERATE"
        span = max(mod_km - high_km, 1e-6)
        score = 35.0 + ((mod_km - miss_distance_km) / span) * 35.0
        action_required = "Routine conjunction monitoring; await fresher ephemeris/CDM"
    else:
        risk_level = "LOW"
        score = max(1.0, 35.0 - (miss_distance_km - mod_km) * 0.4)
        action_required = "Standard catalog screening; no maneuver warranted"

    # Data quality & uncertainty warnings
    warnings = []
    if not has_covariance:
        warnings.append(
            "Public TLE/GP elements lack formal state covariance matrices; score reflects geometric proximity, not certified collision probability."
        )
    if tle_age_days is not None and tle_age_days > 3.0:
        warnings.append(
            f"TLE epoch age is {tle_age_days:.1f} days; SGP4 drag/perturbation drift introduces multi-km along-track uncertainty."
        )
    if rel_speed_km_s > 12.0:
        warnings.append(
            f"Hypervelocity encounter geometry ({rel_speed_km_s:.2f} km/s); high kinetic energy hazard."
        )

    # Encounter-plane 2D Pc (only if covariance or explicit assumed uncertainty sigma is provided)
    pc_value: Optional[float] = None
    pc_methodology: str
    if has_covariance and assumed_sigma_km and assumed_sigma_km > 0:
        combined_radius_km = combined_radius_m / 1000.0
        exponent = -(miss_distance_km ** 2) / (2.0 * (assumed_sigma_km ** 2))
        pc_value = (
            (combined_radius_km ** 2 / (2.0 * (assumed_sigma_km ** 2))) * math.exp(exponent)
            if exponent > -60.0
            else 0.0
        )
        pc_methodology = f"2D B-plane isotropic Pc (covariance sigma={assumed_sigma_km:.2f} km, R_hb={combined_radius_m:.1f} m)"
    elif assumed_sigma_km and assumed_sigma_km > 0:
        combined_radius_km = combined_radius_m / 1000.0
        exponent = -(miss_distance_km ** 2) / (2.0 * (assumed_sigma_km ** 2))
        pc_value = (
            (combined_radius_km ** 2 / (2.0 * (assumed_sigma_km ** 2))) * math.exp(exponent)
            if exponent > -60.0
            else 0.0
        )
        pc_methodology = (
            f"Parametric 2D B-plane sensitivity estimate (ASSUMED isotropic sigma={assumed_sigma_km:.2f} km; NOT operational covariance)"
        )
    else:
        pc_methodology = (
            "Geometric Proximity Screening Score only (no covariance matrix available; Pc not claimed)"
        )

    return {
        "risk_level": risk_level,
        "screening_score": round(score, 1),
        "score_label": "Geometric Proximity Screening Score (0-100)",
        "action_required": action_required,
        "has_covariance": has_covariance,
        "combined_radius_m": combined_radius_m,
        "estimated_probability": f"{pc_value:.2e}" if pc_value is not None else "N/A (No Covariance)",
        "probability_methodology": pc_methodology,
        "uncertainty_warnings": warnings,
    }
