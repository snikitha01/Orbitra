"""
Professional Conjunction & Avoidance Mission Report Generator.
Generates all 12 required report sections as structured JSON and self-contained HTML
(for printing/PDF export or direct download).
"""

from datetime import datetime, timezone
from typing import Any, Dict


def build_mission_report_payload(
    satellite: Dict[str, Any],
    debris: Dict[str, Any],
    conjunction: Dict[str, Any],
    avoidance_plan: Dict[str, Any],
    data_status: Dict[str, Any],
) -> Dict[str, Any]:
    """Assemble the 12-section scientific conjunction & avoidance mission report."""
    generated_at = datetime.now(timezone.utc).isoformat()
    opt = avoidance_plan.get("optimal_plan", {})
    orig_miss = conjunction.get("miss_distance_km", opt.get("original_miss_distance_km", 0.0))
    new_miss = opt.get("achieved_miss_distance_km", orig_miss)

    return {
        "report_id": f"ORB-{satellite.get('norad_id')}-{debris.get('norad_id')}-{generated_at[:10]}",
        "generated_at_utc": generated_at,
        "disclaimer": (
            "RESEARCH & EDUCATIONAL SIMULATION ONLY: ORBITRA is not a certified operational "
            "collision-avoidance system. Simulated maneuvers must never be treated as flight-ready commands."
        ),
        "sections": {
            "1_executive_summary": (
                f"Conjunction assessment between {satellite.get('name')} (NORAD {satellite.get('norad_id')}) "
                f"and {debris.get('name')} (NORAD {debris.get('norad_id')}) identified a baseline closest approach "
                f"of {orig_miss:.4f} km at {conjunction.get('tca')} UTC with relative velocity "
                f"{conjunction.get('relative_speed_km_s', 0):.3f} km/s. "
                f"An optimized {opt.get('maneuver_type', 'PHASING')} burn requiring ΔV = {opt.get('delta_v_total_m_s', 0):.4f} m/s "
                f"executed {avoidance_plan.get('lead_time_hours', 6)} hours prior to TCA increases simulated separation "
                f"to {new_miss:.4f} km (+{(new_miss - orig_miss):.4f} km clearance gain)."
            ),
            "2_object_details": {
                "satellite": {
                    "name": satellite.get("name"),
                    "norad_id": satellite.get("norad_id"),
                    "intl_designator": satellite.get("intl_designator"),
                    "category": satellite.get("category"),
                    "status": satellite.get("status"),
                },
                "debris": {
                    "name": debris.get("name"),
                    "norad_id": debris.get("norad_id"),
                    "intl_designator": debris.get("intl_designator"),
                    "category": debris.get("category"),
                    "status": debris.get("status"),
                },
            },
            "3_data_source_and_timestamp": {
                "data_source_mode": data_status.get("data_source"),
                "last_refresh_utc": data_status.get("last_refresh"),
                "satellite_tle_epoch": satellite.get("tle_epoch"),
                "debris_tle_epoch": debris.get("tle_epoch"),
            },
            "4_original_orbital_parameters": {
                "satellite": satellite.get("orbital_elements", {}),
                "debris": debris.get("orbital_elements", {}),
            },
            "5_closest_approach_details": {
                "tca_utc": conjunction.get("tca"),
                "miss_distance_km": orig_miss,
                "miss_distance_m": conjunction.get("miss_distance_m"),
                "relative_speed_km_s": conjunction.get("relative_speed_km_s"),
                "encounter_angle_deg": conjunction.get("encounter_angle_deg"),
                "relative_position_teme_km": conjunction.get("relative_position"),
                "relative_velocity_teme_km_s": conjunction.get("relative_velocity"),
            },
            "6_risk_assessment_methodology": {
                "risk_level": conjunction.get("risk_level"),
                "screening_score": conjunction.get("screening_score"),
                "score_label": conjunction.get("score_label", "Geometric Proximity Screening Score"),
                "probability_methodology": conjunction.get("probability_methodology"),
                "estimated_probability": conjunction.get("estimated_probability"),
                "uncertainty_warnings": conjunction.get("uncertainty_warnings", []),
            },
            "7_simulation_assumptions": avoidance_plan.get("model_assumptions", []),
            "8_candidate_maneuvers": avoidance_plan.get("candidates", []),
            "9_selected_simulated_maneuver": opt,
            "10_before_after_comparison": [
                {"parameter": "Closest Approach Distance", "original": f"{orig_miss:.4f} km", "modified": f"{new_miss:.4f} km"},
                {"parameter": "Delta-V Required", "original": "0.0000 m/s", "modified": f"{opt.get('delta_v_total_m_s', 0):.4f} m/s"},
                {"parameter": "Encounter Time (TCA)", "original": conjunction.get("tca"), "modified": opt.get("new_tca")},
                {"parameter": "Target Clearance Satisfied", "original": "NO" if orig_miss < avoidance_plan.get("target_clearance_km", 25) else "YES", "modified": "YES" if new_miss >= avoidance_plan.get("target_clearance_km", 25) else "PARTIAL"},
            ],
            "11_delta_v_calculation": {
                "rtn_components_m_s": opt.get("delta_v_rtn_m_s"),
                "teme_vector_m_s": opt.get("dv_vector_teme_m_s"),
                "total_magnitude_m_s": opt.get("delta_v_total_m_s"),
                "burn_epoch_utc": opt.get("burn_time"),
                "semi_major_axis_shift_km": opt.get("semi_major_axis_change_km"),
            },
            "12_remaining_limitations": [
                "Public GP/TLE data omits covariance matrices required for certified Conjunction Data Message (CDM) Pc.",
                "SGP4 analytic theory accuracy degrades over multi-day horizons due to unmodeled atmospheric density fluctuations.",
                "Cowell RK4 post-burn propagator includes Earth mu + J2 harmonic only (no SRP, drag, or finite-burn thrust profile).",
            ],
        },
    }


def render_report_html(report: Dict[str, Any]) -> str:
    """Render a clean printable HTML document for PDF export."""
    sec = report["sections"]
    sat = sec["2_object_details"]["satellite"]
    deb = sec["2_object_details"]["debris"]
    comp_rows = "".join(
        f"<tr><td>{r['parameter']}</td><td>{r['original']}</td><td><b>{r['modified']}</b></td></tr>"
        for r in sec["10_before_after_comparison"]
    )
    cand_rows = "".join(
        f"<tr><td>{c['plan_name']}</td><td>{c['maneuver_type']}</td><td>{c['delta_v_total_m_s']:.3f} m/s</td><td>{c['result_miss_distance_km']:.3f} km</td><td>{'SAFE' if c['is_safe'] else 'MARGINAL'}</td></tr>"
        for c in sec["8_candidate_maneuvers"]
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>ORBITRA Mission Report - {report['report_id']}</title>
<style>
  body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 36px; line-height: 1.5; }}
  h1 {{ color: #0284c7; border-bottom: 2px solid #0284c7; padding-bottom: 8px; margin-bottom: 4px; }}
  h2 {{ color: #0369a1; margin-top: 24px; font-size: 16px; border-left: 4px solid #0284c7; padding-left: 10px; }}
  .banner {{ background: #fef2f2; border: 1px solid #ef4444; color: #991b1b; padding: 10px 14px; border-radius: 6px; font-size: 12px; margin: 14px 0; }}
  .meta {{ font-size: 12px; color: #475569; margin-bottom: 18px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }}
  th, td {{ border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }}
  th {{ background: #f1f5f9; }}
  ul {{ font-size: 13px; color: #334155; }}
</style>
</head>
<body>
  <h1>ORBITRA — Conjunction & Avoidance Simulation Report</h1>
  <div class="meta">Report ID: <b>{report['report_id']}</b> | Generated: {report['generated_at_utc']} | Data Source: {sec['3_data_source_and_timestamp']['data_source_mode']}</div>
  <div class="banner"><b>SIMULATION DISCLAIMER:</b> {report['disclaimer']}</div>

  <h2>1. Executive Summary</h2>
  <p>{sec['1_executive_summary']}</p>

  <h2>2. Tracked Objects & Data Provenance</h2>
  <table>
    <tr><th>Role</th><th>Name</th><th>NORAD ID</th><th>Designator</th><th>Category / Status</th><th>TLE Epoch</th></tr>
    <tr><td>Primary Asset</td><td>{sat['name']}</td><td>{sat['norad_id']}</td><td>{sat['intl_designator']}</td><td>{sat['category']} / {sat['status']}</td><td>{sec['3_data_source_and_timestamp']['satellite_tle_epoch']}</td></tr>
    <tr><td>Intruder / Debris</td><td>{deb['name']}</td><td>{deb['norad_id']}</td><td>{deb['intl_designator']}</td><td>{deb['category']} / {deb['status']}</td><td>{sec['3_data_source_and_timestamp']['debris_tle_epoch']}</td></tr>
  </table>

  <h2>3. Closest Approach & Risk Methodology</h2>
  <p><b>TCA:</b> {sec['5_closest_approach_details']['tca_utc']} | <b>Miss Distance:</b> {sec['5_closest_approach_details']['miss_distance_km']} km | <b>Relative Velocity:</b> {sec['5_closest_approach_details']['relative_speed_km_s']} km/s</p>
  <p><b>Risk Level:</b> {sec['6_risk_assessment_methodology']['risk_level']} | <b>Score:</b> {sec['6_risk_assessment_methodology']['screening_score']}/100 ({sec['6_risk_assessment_methodology']['score_label']})</p>
  <p><b>Probability / Uncertainty Note:</b> {sec['6_risk_assessment_methodology']['probability_methodology']}</p>

  <h2>4. Before / After Trajectory Comparison</h2>
  <table>
    <tr><th>Parameter</th><th>Original Orbit</th><th>Modified Orbit</th></tr>
    {comp_rows}
  </table>

  <h2>5. Candidate Maneuver Trade-Space</h2>
  <table>
    <tr><th>Candidate Plan</th><th>Type</th><th>Delta-V</th><th>Result Miss Distance</th><th>Clearance Status</th></tr>
    {cand_rows}
  </table>

  <h2>6. Delta-V & Burn Vector Details</h2>
  <p><b>RTN Components:</b> {sec['11_delta_v_calculation']['rtn_components_m_s']} m/s | <b>Total ΔV:</b> {sec['11_delta_v_calculation']['total_magnitude_m_s']} m/s | <b>Burn Epoch:</b> {sec['11_delta_v_calculation']['burn_epoch_utc']}</p>

  <h2>7. Simulation Assumptions & Remaining Limitations</h2>
  <ul>{"".join(f"<li>{a}</li>" for a in sec['7_simulation_assumptions'] + sec['12_remaining_limitations'])}</ul>
</body>
</html>"""
