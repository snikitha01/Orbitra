"""
Automated Scientific Test Suite for ORBITRA Astrodynamics Core.
Validates:
1. TLE parsing & invalid/malformed TLE rejection.
2. SGP4 orbital propagation.
3. Classical Keplerian orbital element conversion.
4. Coordinate transformations TEME -> ECEF -> Geodetic (WGS84).
5. Numerical Cowell RK4 propagation with J2 oblateness perturbation.
6. Relative position, relative velocity, and closest approach (TCA) refinement.
7. Collision risk transparency (Geometric Screening Score vs assumed-sigma B-plane Pc).
8. Maneuver state-vector modification (LVLH/RTN frame) & post-burn RK4 propagation.
9. Autonomous avoidance optimization constraints.
"""

import math
from datetime import datetime, timedelta, timezone

from app.services.collision_risk import assess_conjunction_risk
from app.services.conjunction_screening import calculate_conjunction_geometry
from app.services.coordinate_transform import datetime_to_jd, ecef_to_geodetic, teme_to_ecef
from app.services.maneuver_optimizer import (
    build_lvlh_basis,
    plan_avoidance_options,
    simulate_burn_and_encounter,
)
from app.services.orbital_propagation import (
    calculate_keplerian_elements,
    numerical_propagate_rk4,
    parse_tle_to_satrec,
    propagate_sgp4,
)
from app.services.tle_parser import parse_tle_epoch, parse_tle_metadata, validate_tle_lines
from app.utils.vec3 import v_dot, v_norm

ISS_LINE1 = "1 25544U 98067A   26335.00000000  .00014896  00000+0  26814-3 0  9998"
ISS_LINE2 = "2 25544  51.6415 160.7104 0005721 120.3012 324.9085 15.49842106484307"

DEB_LINE1 = "1 43013U 71067L   26335.00000000  .00000620  00000+0  78100-4 0  9990"
DEB_LINE2 = "2 43013  98.2000 316.2000 0005900 118.2000 217.0000 15.49810000481200"


def test_tle_parsing_and_invalid_handling():
    ok, err = validate_tle_lines(ISS_LINE1, ISS_LINE2)
    assert ok and err is None
    meta = parse_tle_metadata("ISS (ZARYA)", ISS_LINE1, ISS_LINE2)
    assert meta["norad_id"] == 25544
    assert 51.0 < meta["inclination_deg"] < 52.0
    ep = parse_tle_epoch(ISS_LINE1)
    assert ep is not None and ep.year == 2026

    # Invalid / malformed TLE checks
    ok_bad, err_bad = validate_tle_lines("1 25544U BAD", "2 99999 BAD")
    assert not ok_bad and err_bad is not None
    ok_mismatch, err_mismatch = validate_tle_lines(ISS_LINE1, DEB_LINE2)
    assert not ok_mismatch and "mismatch" in err_mismatch.lower()
    print("✓ TLE parsing & malformed-record rejection validated")


def test_sgp4_propagation():
    sat = parse_tle_to_satrec(ISS_LINE1, ISS_LINE2)
    dt = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)
    r, v, err = propagate_sgp4(sat, dt)
    assert err == 0, f"SGP4 propagation failed with error {err}"
    r_mag = v_norm(r)
    v_mag = v_norm(v)
    assert 6550.0 < r_mag < 6900.0, f"Unexpected orbital radius: {r_mag} km"
    assert 7.2 < v_mag < 8.1, f"Unexpected orbital speed: {v_mag} km/s"
    print(f"✓ SGP4 Propagation validated: r={r_mag:.2f} km, v={v_mag:.3f} km/s")


def test_keplerian_elements_conversion():
    r = (6800.0, 0.0, 0.0)
    v = (0.0, 7.66, 0.0)
    elem = calculate_keplerian_elements(r, v)
    assert elem["semi_major_axis_km"] > 6700.0
    assert elem["eccentricity"] < 0.05
    assert 90.0 < elem["period_minutes"] < 100.0
    print(f"✓ Keplerian conversion validated: Period={elem['period_minutes']} min, e={elem['eccentricity']}")


def test_coordinate_transforms():
    dt = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)
    jd = datetime_to_jd(dt)
    assert jd > 2460000.0

    r_teme = (6800.0, 0.0, 0.0)
    v_teme = (0.0, 7.66, 0.0)
    r_ecef, v_ecef = teme_to_ecef(r_teme, v_teme, dt)
    assert len(r_ecef) == 3 and len(v_ecef) == 3

    lat, lon, alt = ecef_to_geodetic(r_ecef)
    assert -90.0 <= lat <= 90.0
    assert -180.0 <= lon <= 180.0
    assert 300.0 < alt < 500.0
    print(f"✓ Coordinate transforms validated: Lat={lat:.2f}°, Lon={lon:.2f}°, Alt={alt:.2f} km")


def test_numerical_rk4_propagation():
    r0 = (6800.0, 0.0, 0.0)
    v0 = (0.0, 7.66, 0.0)
    r_end, v_end, hist = numerical_propagate_rk4(r0, v0, 300.0, step_seconds=30.0, include_j2=True)
    assert len(hist) == 11
    assert 6700.0 < v_norm(r_end) < 6900.0
    assert 7.0 < v_norm(v_end) < 8.2
    print(f"✓ Numerical Cowell RK4 (with J2) validated: {len(hist)} steps evaluated")


def test_conjunction_and_risk_transparency():
    start = datetime(2026, 12, 1, 8, 30, 0, tzinfo=timezone.utc)
    res = calculate_conjunction_geometry(
        (ISS_LINE1, ISS_LINE2),
        (DEB_LINE1, DEB_LINE2),
        start,
        window_hours=12.0,
        coarse_step_sec=30.0,
        max_screening_km=500.0,
    )
    assert res is not None
    assert res["miss_distance_km"] < 2.0
    assert res["relative_speed_km_s"] > 10.0
    assert res["has_covariance"] is False
    assert "No Covariance" in res["estimated_probability"]

    # Check explicit covariance sensitivity calculation
    risk_cov = assess_conjunction_risk(0.5, 14.0, has_covariance=False, assumed_sigma_km=1.0)
    assert risk_cov["risk_level"] == "CRITICAL"
    assert "Parametric" in risk_cov["probability_methodology"]
    print(
        f"✓ Conjunction screening & risk methodology validated: miss={res['miss_distance_km']} km, rel_v={res['relative_speed_km_s']} km/s"
    )


def test_lvlh_maneuver_and_optimization():
    r = (6800.0, 0.0, 0.0)
    v = (0.0, 7.66, 0.0)
    u_r, u_t, u_n = build_lvlh_basis(r, v)
    assert math.isclose(v_norm(u_r), 1.0, rel_tol=1e-6)
    assert math.isclose(v_norm(u_t), 1.0, rel_tol=1e-6)
    assert math.isclose(v_norm(u_n), 1.0, rel_tol=1e-6)
    assert abs(v_dot(u_r, u_t)) < 1e-6
    assert abs(v_dot(u_t, u_n)) < 1e-6

    start = datetime(2026, 12, 1, 8, 30, 0, tzinfo=timezone.utc)
    conj = calculate_conjunction_geometry((ISS_LINE1, ISS_LINE2), (DEB_LINE1, DEB_LINE2), start, window_hours=12.0, coarse_step_sec=30.0)
    assert conj is not None
    tca = datetime.fromisoformat(conj["tca"])
    burn_time = tca - timedelta(hours=4)
    sim = simulate_burn_and_encounter(
        (ISS_LINE1, ISS_LINE2), (DEB_LINE1, DEB_LINE2), burn_time, tca, (0.0, 0.5, 0.0)
    )
    assert sim["delta_v_total_m_s"] == 0.5
    assert sim["new_miss_distance_km"] > conj["miss_distance_km"]

    plan = plan_avoidance_options(
        (ISS_LINE1, ISS_LINE2),
        (DEB_LINE1, DEB_LINE2),
        tca,
        lead_time_hours=4.0,
        target_clearance_km=20.0,
        max_delta_v_m_s=3.0,
    )
    opt = plan["optimal_plan"]
    assert opt["delta_v_total_m_s"] <= 3.0
    assert opt["achieved_miss_distance_km"] >= 19.5
    assert len(plan["candidates"]) >= 4
    print(
        f"✓ LVLH maneuver & optimization validated: opt ΔV={opt['delta_v_total_m_s']} m/s, new miss={opt['achieved_miss_distance_km']} km"
    )


if __name__ == "__main__":
    test_tle_parsing_and_invalid_handling()
    test_sgp4_propagation()
    test_keplerian_elements_conversion()
    test_coordinate_transforms()
    test_numerical_rk4_propagation()
    test_conjunction_and_risk_transparency()
    test_lvlh_maneuver_and_optimization()
    print("\nALL SCIENTIFIC CORE TESTS PASSED SUCCESSFULLY!")
