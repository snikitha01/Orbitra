import {
  AvoidancePlanResponse,
  ConjunctionAlert,
  RiskThresholds,
  SatelliteItem,
  SystemEvent,
  SystemStatus,
} from "../types/orbitra";

const BASE_URL = "";

export async function fetchCatalogObjects(
  category?: string,
  search?: string,
  offsetHours = 0
): Promise<SatelliteItem[]> {
  const params = new URLSearchParams();
  if (category) params.append("category", category);
  if (search) params.append("search", search);
  if (offsetHours !== 0) params.append("offset_hours", String(offsetHours));

  const res = await fetch(`${BASE_URL}/api/satellites/objects?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch catalog objects");
  return res.json();
}

export async function fetchOrbitPath(
  noradId: number,
  points = 96,
  offsetHours = 0
): Promise<{
  norad_id: number;
  name: string;
  period_minutes: number;
  trajectory: Array<{ t_offset_sec: number; r: [number, number, number]; v: [number, number, number] }>;
}> {
  const res = await fetch(
    `${BASE_URL}/api/satellites/objects/${noradId}/orbit_path?points=${points}&offset_hours=${offsetHours}`
  );
  if (!res.ok) throw new Error(`Failed to fetch trajectory for ${noradId}`);
  return res.json();
}

export async function compareTwoObjects(idA: number, idB: number, offsetHours = 0) {
  const res = await fetch(
    `${BASE_URL}/api/satellites/compare?id_a=${idA}&id_b=${idB}&offset_hours=${offsetHours}`
  );
  if (!res.ok) throw new Error("Failed to compare objects");
  return res.json();
}

export async function fetchActiveAlerts(
  thresholds?: RiskThresholds,
  assumedSigmaKm?: number | null
): Promise<ConjunctionAlert[]> {
  const params = new URLSearchParams();
  if (thresholds) {
    params.append("critical_km", String(thresholds.critical_km));
    params.append("high_km", String(thresholds.high_km));
    params.append("moderate_km", String(thresholds.moderate_km));
  }
  if (assumedSigmaKm && assumedSigmaKm > 0) {
    params.append("assumed_sigma_km", String(assumedSigmaKm));
  }
  const res = await fetch(`${BASE_URL}/api/conjunctions/active_alerts?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch conjunction alerts");
  return res.json();
}

export async function screenConjunctionPair(
  satNoradId: number,
  debNoradId: number,
  windowHours = 36,
  thresholds?: RiskThresholds,
  assumedSigmaKm?: number | null,
  includeTimeline = true
): Promise<ConjunctionAlert> {
  const res = await fetch(`${BASE_URL}/api/conjunctions/screen`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sat_norad_id: satNoradId,
      deb_norad_id: debNoradId,
      window_hours: windowHours,
      coarse_step_sec: 45,
      max_screening_km: 1500,
      critical_km: thresholds?.critical_km ?? 1.0,
      high_km: thresholds?.high_km ?? 5.0,
      moderate_km: thresholds?.moderate_km ?? 25.0,
      assumed_sigma_km: assumedSigmaKm && assumedSigmaKm > 0 ? assumedSigmaKm : null,
      include_timeline: includeTimeline,
    }),
  });
  if (!res.ok) throw new Error("Failed to screen conjunction pair");
  return res.json();
}

export async function planAvoidanceManeuver(
  satNoradId: number,
  debNoradId: number,
  tcaIso: string,
  leadTimeHours = 6.0,
  targetClearanceKm = 25.0,
  maxDeltaV = 5.0,
  saveReplay = true
): Promise<AvoidancePlanResponse> {
  const res = await fetch(`${BASE_URL}/api/avoidance/plan_avoidance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sat_norad_id: satNoradId,
      deb_norad_id: debNoradId,
      tca_iso: tcaIso,
      lead_time_hours: leadTimeHours,
      target_clearance_km: targetClearanceKm,
      max_delta_v_m_s: maxDeltaV,
      save_replay: saveReplay,
    }),
  });
  if (!res.ok) throw new Error("Failed to compute avoidance maneuver");
  return res.json();
}

export async function simulateCustomBurn(
  satNoradId: number,
  debNoradId: number,
  burnTimeIso: string,
  tcaOriginalIso: string,
  deltaVR = 0.0,
  deltaVT = 0.0,
  deltaVN = 0.0,
  includeJ2 = true
) {
  const res = await fetch(`${BASE_URL}/api/avoidance/custom_burn`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sat_norad_id: satNoradId,
      deb_norad_id: debNoradId,
      burn_time_iso: burnTimeIso,
      tca_original_iso: tcaOriginalIso,
      delta_v_r_m_s: deltaVR,
      delta_v_t_m_s: deltaVT,
      delta_v_n_m_s: deltaVN,
      include_j2: includeJ2,
    }),
  });
  if (!res.ok) throw new Error("Failed to execute custom burn simulation");
  return res.json();
}

export async function fetchManeuverHistory() {
  const res = await fetch(`${BASE_URL}/api/avoidance/history`);
  if (!res.ok) throw new Error("Failed to fetch maneuver replay history");
  return res.json();
}

export async function runWhatIfLaboratory(params: {
  altitude_km: number;
  inclination_deg: number;
  velocity_offset_m_s: number;
  debris_crossing_angle_deg: number;
  initial_miss_km: number;
  maneuver_delta_v_m_s: number;
  lead_time_hours: number;
  include_j2: boolean;
}) {
  const res = await fetch(`${BASE_URL}/api/avoidance/what_if`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error("Failed to execute What-If Laboratory simulation");
  return res.json();
}

export async function fetchAnalyticsMetrics() {
  const res = await fetch(`${BASE_URL}/api/analytics/metrics`);
  if (!res.ok) throw new Error("Failed to fetch analytics metrics");
  return res.json();
}

export async function fetchSustainabilityInsights() {
  const res = await fetch(`${BASE_URL}/api/analytics/sustainability_insights`);
  if (!res.ok) throw new Error("Failed to fetch sustainability insights");
  return res.json();
}

export async function generateMissionReport(
  satNoradId: number,
  debNoradId: number,
  tcaIso: string,
  leadTimeHours = 6.0,
  targetClearanceKm = 25.0,
  format: "json" | "html" = "json"
) {
  const res = await fetch(`${BASE_URL}/api/analytics/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sat_norad_id: satNoradId,
      deb_norad_id: debNoradId,
      tca_iso: tcaIso,
      lead_time_hours: leadTimeHours,
      target_clearance_km: targetClearanceKm,
      format,
    }),
  });
  if (!res.ok) throw new Error("Failed to generate mission report");
  return format === "html" ? res.text() : res.json();
}

export async function fetchSystemStatus(): Promise<SystemStatus> {
  const res = await fetch(`${BASE_URL}/api/satellites/status`);
  if (!res.ok) throw new Error("Failed to fetch system data status");
  return res.json();
}

export async function refreshLiveCatalog(group: string) {
  const res = await fetch(`${BASE_URL}/api/satellites/refresh?group=${encodeURIComponent(group)}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to refresh CelesTrak feed");
  return res.json();
}

export async function resetToSampleCatalog() {
  const res = await fetch(`${BASE_URL}/api/satellites/reset_sample`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to reset catalog");
  return res.json();
}

export async function fetchSystemEvents(): Promise<SystemEvent[]> {
  const res = await fetch(`${BASE_URL}/api/satellites/events`);
  if (!res.ok) throw new Error("Failed to fetch system events");
  return res.json();
}
