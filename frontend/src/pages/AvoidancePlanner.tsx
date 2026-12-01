import React, { useEffect, useState } from "react";
import { AvoidancePlanResponse, ConjunctionAlert, SatelliteItem } from "../types/orbitra";
import {
  fetchManeuverHistory,
  planAvoidanceManeuver,
  runWhatIfLaboratory,
  simulateCustomBurn,
} from "../services/api";
import { Globe3D } from "../components/globe/Globe3D";
import {
  Cpu,
  Flame,
  Sliders,
  Sparkles,
  FileText,
  FlaskConical,
  History,
  Info,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface AvoidancePlannerProps {
  objects: SatelliteItem[];
  alerts: ConjunctionAlert[];
  targetAlert?: ConjunctionAlert | null;
  onGenerateReport: (plan: AvoidancePlanResponse) => void;
}

export const AvoidancePlanner: React.FC<AvoidancePlannerProps> = ({
  objects,
  alerts,
  targetAlert,
  onGenerateReport,
}) => {
  const [subTab, setSubTab] = useState<"optimizer" | "whatif" | "replay">("optimizer");
  const [selectedAlert, setSelectedAlert] = useState<ConjunctionAlert | null>(
    targetAlert || (alerts.length > 0 ? alerts[0] : null)
  );

  const [leadTimeHours, setLeadTimeHours] = useState(6.0);
  const [targetClearanceKm, setTargetClearanceKm] = useState(25.0);
  const [maxDeltaV, setMaxDeltaV] = useState(5.0);
  const [planResult, setPlanResult] = useState<AvoidancePlanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedPlanIndex, setSelectedPlanIndex] = useState<number | "optimal">("optimal");
  const [orbitViewMode, setOrbitViewMode] = useState<"both" | "original" | "modified">("both");

  // Custom impulse
  const [customDvR, setCustomDvR] = useState(0.0);
  const [customDvT, setCustomDvT] = useState(0.85);
  const [customDvN, setCustomDvN] = useState(0.0);
  const [customBurnResult, setCustomBurnResult] = useState<any>(null);

  // What-If Lab
  const [whatIfParams, setWhatIfParams] = useState({
    altitude_km: 550,
    inclination_deg: 53,
    velocity_offset_m_s: 0,
    debris_crossing_angle_deg: 90,
    initial_miss_km: 0.5,
    maneuver_delta_v_m_s: 1.0,
    lead_time_hours: 4.0,
    include_j2: true,
  });
  const [whatIfResult, setWhatIfResult] = useState<any>(null);

  // Mission Replay History
  const [replayList, setReplayList] = useState<any[]>([]);

  useEffect(() => {
    if (targetAlert) setSelectedAlert(targetAlert);
  }, [targetAlert]);

  const handleComputeAvoidance = async () => {
    if (!selectedAlert) return;
    setLoading(true);
    try {
      const res = await planAvoidanceManeuver(
        selectedAlert.satellite_id,
        selectedAlert.debris_id,
        selectedAlert.tca,
        leadTimeHours,
        targetClearanceKm,
        maxDeltaV,
        true
      );
      setPlanResult(res);
      setSelectedPlanIndex("optimal");
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedAlert) {
      handleComputeAvoidance();
    }
  }, [selectedAlert]);

  useEffect(() => {
    if (subTab === "replay") {
      fetchManeuverHistory().then(setReplayList).catch(console.error);
    }
  }, [subTab]);

  const handleExecuteCustomBurn = async () => {
    if (!selectedAlert) return;
    setLoading(true);
    try {
      const burnTime = new Date(
        new Date(selectedAlert.tca).getTime() - leadTimeHours * 3600 * 1000
      ).toISOString();
      const res = await simulateCustomBurn(
        selectedAlert.satellite_id,
        selectedAlert.debris_id,
        burnTime,
        selectedAlert.tca,
        customDvR,
        customDvT,
        customDvN,
        true
      );
      setCustomBurnResult(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRunWhatIf = async () => {
    setLoading(true);
    try {
      const res = await runWhatIfLaboratory(whatIfParams);
      setWhatIfResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const activeSamples =
    selectedPlanIndex === "optimal"
      ? planResult?.optimal_plan?.trajectory_samples
      : planResult?.candidates?.[selectedPlanIndex]?.trajectory_samples;

  const originalTraj =
    orbitViewMode !== "modified"
      ? activeSamples?.map((s) => s.orig_sat_pos || s.sat_pos)
      : undefined;
  const modifiedTraj =
    orbitViewMode !== "original" ? activeSamples?.map((s) => s.sat_pos) : undefined;
  const debrisTraj = activeSamples?.map((s) => s.deb_pos);

  const activeDeltaV =
    selectedPlanIndex === "optimal"
      ? planResult?.optimal_plan?.delta_v_total_m_s
      : planResult?.candidates?.[selectedPlanIndex]?.delta_v_total_m_s;
  const activeNewMiss =
    selectedPlanIndex === "optimal"
      ? planResult?.optimal_plan?.achieved_miss_distance_km
      : planResult?.candidates?.[selectedPlanIndex]?.result_miss_distance_km;
  const activeNewTca =
    selectedPlanIndex === "optimal"
      ? planResult?.optimal_plan?.new_tca
      : planResult?.candidates?.[selectedPlanIndex]?.new_tca;

  return (
    <div className="relative w-full h-full flex flex-col font-mono select-none overflow-hidden">
      {/* Header */}
      <header className="px-5 py-3 glass-panel border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 z-10 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
            <Cpu className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white tracking-wider">AUTONOMOUS AVOIDANCE PLANNER</h2>
            <p className="text-[10px] text-slate-400">
              LVLH IMPULSE OPTIMIZATION · COWELL RK4 + J2 PROPAGATION · SIMULATION ONLY
            </p>
          </div>
        </div>

        {/* Sub-Mode Tabs */}
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setSubTab("optimizer")}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 ${
              subTab === "optimizer"
                ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/40"
                : "bg-slate-900 text-slate-400"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Maneuver Optimizer
          </button>
          <button
            onClick={() => setSubTab("whatif")}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 ${
              subTab === "whatif"
                ? "bg-violet-500/25 text-violet-300 border border-violet-400/40"
                : "bg-slate-900 text-slate-400"
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" /> What-If Lab
          </button>
          <button
            onClick={() => setSubTab("replay")}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 ${
              subTab === "replay"
                ? "bg-cyan-500/25 text-cyan-300 border border-cyan-400/40"
                : "bg-slate-900 text-slate-400"
            }`}
          >
            <History className="w-3.5 h-3.5" /> Mission Replay
          </button>
          {planResult && (
            <button
              onClick={() => onGenerateReport(planResult)}
              className="px-3 py-1.5 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/40 text-cyan-200 font-bold flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" /> Generate Report
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      {subTab === "whatif" ? (
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="p-3 rounded-lg bg-violet-950/30 border border-violet-500/40 text-xs text-violet-200 flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-violet-400 shrink-0" />
            <strong>HYPOTHETICAL WHAT-IF LABORATORY:</strong> Synthetic orbital experiment (distinct from tracked NORAD catalog objects).
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="glass-panel p-4 rounded-xl border border-slate-800 space-y-3 text-xs">
              <h3 className="font-bold text-violet-300">Hypothetical Orbital Parameters</h3>
              {[
                { key: "altitude_km", label: "Initial Altitude (km)", min: 250, max: 2000, step: 25 },
                { key: "inclination_deg", label: "Inclination (deg)", min: 0, max: 120, step: 1 },
                { key: "velocity_offset_m_s", label: "Velocity Offset (m/s)", min: -100, max: 100, step: 5 },
                { key: "debris_crossing_angle_deg", label: "Crossing Angle (deg)", min: 10, max: 180, step: 5 },
                { key: "initial_miss_km", label: "Baseline Miss Distance (km)", min: 0, max: 25, step: 0.25 },
                { key: "maneuver_delta_v_m_s", label: "Prograde Delta-V (m/s)", min: 0, max: 5, step: 0.1 },
                { key: "lead_time_hours", label: "Burn Lead Time (h)", min: 0.5, max: 12, step: 0.5 },
              ].map((ctrl) => (
                <div key={ctrl.key}>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">{ctrl.label}</span>
                    <strong className="text-white">{(whatIfParams as any)[ctrl.key]}</strong>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={(whatIfParams as any)[ctrl.key]}
                    onChange={(e) =>
                      setWhatIfParams({ ...whatIfParams, [ctrl.key]: Number(e.target.value) })
                    }
                    className="w-full accent-violet-400"
                  />
                </div>
              ))}
              <button
                onClick={handleRunWhatIf}
                disabled={loading}
                className="w-full py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-bold"
              >
                {loading ? "Integrating RK4..." : "Run Hypothetical Simulation"}
              </button>
            </div>

            <div className="lg:col-span-2 glass-panel p-5 rounded-xl border border-slate-800 space-y-4 text-xs">
              {!whatIfResult ? (
                <div className="h-full flex items-center justify-center text-slate-400">
                  Adjust parameters on the left and click "Run Hypothetical Simulation".
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400">ORBITAL SPEED</span>
                      <p className="text-base font-bold text-cyan-400">{whatIfResult.orbital_speed_km_s} km/s</p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400">BASELINE MISS</span>
                      <p className="text-base font-bold text-red-400">{whatIfResult.baseline_min_separation_km} km</p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400">MANEUVERED MISS</span>
                      <p className="text-base font-bold text-emerald-400">{whatIfResult.maneuvered_min_separation_km} km</p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400">CLEARANCE GAIN</span>
                      <p className="text-base font-bold text-white">+{whatIfResult.clearance_gain_km} km</p>
                    </div>
                  </div>

                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={whatIfResult.timeline}>
                        <XAxis dataKey="t_hours" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                        <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} />
                        <Tooltip contentStyle={{ backgroundColor: "#0f172a", fontSize: 10 }} />
                        <Line type="monotone" dataKey="baseline_separation_km" name="Baseline (km)" stroke="#ef4444" dot={false} />
                        <Line type="monotone" dataKey="maneuvered_separation_km" name="Maneuvered (km)" stroke="#10b981" dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : subTab === "replay" ? (
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
            <h3 className="text-sm font-bold text-white">MISSION REPLAY ARCHIVE (SQLITE PERSISTED)</h3>
            <p className="text-[11px] text-slate-400">
              Select any previously simulated avoidance maneuver to restore its 3D trajectory & comparison metrics.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {replayList.length === 0 ? (
              <div className="text-xs text-slate-500">No saved simulations yet. Run the optimizer to record a mission.</div>
            ) : (
              replayList.map((item) => (
                <div key={item.id} className="glass-panel p-4 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="flex justify-between font-bold">
                    <span className="text-cyan-300">
                      SIM #{item.id}: {item.sat_name} vs {item.deb_name}
                    </span>
                    <span className="text-emerald-400">ΔV {item.delta_v_total_m_s} m/s</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Original Miss: <strong className="text-red-400">{item.original_miss_km} km</strong> → Modified:{" "}
                    <strong className="text-emerald-400">{item.new_miss_km} km</strong> · Lead: {item.lead_time_hours}h
                  </div>
                  <button
                    onClick={() => {
                      setPlanResult(item.payload);
                      setSubTab("optimizer");
                    }}
                    className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px]"
                  >
                    Replay Simulation in 3D
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : !selectedAlert ? (
        <div className="w-full h-full flex items-center justify-center font-mono text-slate-400">
          No active conjunction target selected. Select an alert from Mission Control or Conjunction Monitor.
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Controls & Comparison Panel */}
          <div className="w-full lg:w-[490px] glass-panel border-r border-cyan-500/20 p-4 flex flex-col overflow-y-auto z-10 gap-4 text-xs">
            {/* Target Scenario Selector */}
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[10px] text-slate-400 font-bold uppercase">ACTIVE CONJUNCTION PAIR</span>
                <select
                  value={`${selectedAlert.satellite_id}-${selectedAlert.debris_id}`}
                  onChange={(e) => {
                    const found = alerts.find(
                      (a) => `${a.satellite_id}-${a.debris_id}` === e.target.value
                    );
                    if (found) setSelectedAlert(found);
                  }}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[10px] text-cyan-300"
                >
                  {alerts.map((a, i) => (
                    <option key={i} value={`${a.satellite_id}-${a.debris_id}`}>
                      {a.satellite_name} vs {a.debris_name} ({a.miss_distance_km} km)
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-[11px] text-slate-300 flex justify-between">
                <span>TCA: {selectedAlert.tca.substring(11, 19)} UTC</span>
                <span>
                  Original Miss: <strong className="text-red-400">{selectedAlert.miss_distance_km} km</strong>
                </span>
              </div>
            </div>

            {/* Optimization Sliders */}
            <div className="space-y-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800">
              <span className="text-[10px] text-cyan-400 font-bold uppercase flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" /> Maneuver Parameters & Constraints
              </span>
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Burn Lead Time Prior to TCA</span>
                  <strong className="text-white">{leadTimeHours.toFixed(1)} h</strong>
                </div>
                <input
                  type="range"
                  min={1}
                  max={24}
                  step={0.5}
                  value={leadTimeHours}
                  onChange={(e) => setLeadTimeHours(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Target Safety Clearance</span>
                  <strong className="text-emerald-400">{targetClearanceKm} km</strong>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={targetClearanceKm}
                  onChange={(e) => setTargetClearanceKm(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Max Delta-V Budget</span>
                  <strong className="text-amber-300">{maxDeltaV.toFixed(1)} m/s</strong>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={maxDeltaV}
                  onChange={(e) => setMaxDeltaV(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>
              <button
                onClick={handleComputeAvoidance}
                disabled={loading}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
              >
                {loading ? "Optimizing Delta-V..." : "Re-Run Autonomous Optimization"}
              </button>
            </div>

            {/* Required Comparison Table: Original vs Modified Orbit */}
            {planResult && (
              <div className="p-3 rounded-xl bg-slate-900/80 border border-emerald-500/35 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase">
                    BEFORE / AFTER ORBIT COMPARISON
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                    {selectedPlanIndex === "optimal" ? "OPTIMIZED" : "CANDIDATE"}
                  </span>
                </div>
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-left">
                      <th className="py-1">Parameter</th>
                      <th className="py-1 text-red-300">Original Orbit</th>
                      <th className="py-1 text-emerald-300">Modified Orbit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    <tr>
                      <td className="py-1 text-slate-400">Closest Approach</td>
                      <td className="text-red-400 font-bold">
                        {planResult.optimal_plan.original_miss_distance_km ?? selectedAlert.miss_distance_km} km
                      </td>
                      <td className="text-emerald-400 font-bold">
                        {activeNewMiss?.toFixed(3) ?? "--"} km
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-400">Delta-V (ΔV)</td>
                      <td>0.000 m/s</td>
                      <td className="text-cyan-300 font-bold">{activeDeltaV?.toFixed(4) ?? "--"} m/s</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-400">Encounter Time</td>
                      <td>{selectedAlert.tca.substring(11, 19)} UTC</td>
                      <td>{activeNewTca?.substring(11, 19) ?? "--"} UTC</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-slate-400">Clearance Gain</td>
                      <td>0.00 km</td>
                      <td className="text-emerald-300 font-bold">
                        +
                        {(
                          (activeNewMiss ?? 0) -
                          (planResult.optimal_plan.original_miss_distance_km ?? selectedAlert.miss_distance_km)
                        ).toFixed(2)}{" "}
                        km
                      </td>
                    </tr>
                  </tbody>
                </table>
                {planResult.optimal_plan.secondary_conjunction_warnings?.map((w, wi) => (
                  <div key={wi} className="text-[10px] text-amber-300 pt-1">
                    ⚠ {w}
                  </div>
                ))}
              </div>
            )}

            {/* Candidate Maneuvers Trade Space */}
            {planResult && (
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold uppercase">
                  <span>CANDIDATE MANEUVERS</span>
                  <button
                    onClick={() => setSelectedPlanIndex("optimal")}
                    className={`px-2 py-0.5 rounded ${
                      selectedPlanIndex === "optimal"
                        ? "bg-emerald-500/25 text-emerald-300"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    Select Optimal
                  </button>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {planResult.candidates.map((c, idx) => (
                    <div
                      key={idx}
                      onClick={() => setSelectedPlanIndex(idx)}
                      className={`p-2 rounded-lg border cursor-pointer ${
                        selectedPlanIndex === idx
                          ? "bg-cyan-500/20 border-cyan-400"
                          : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex justify-between font-bold text-[11px]">
                        <span className="text-slate-200">{c.plan_name}</span>
                        <span className={c.is_safe ? "text-emerald-400" : "text-amber-400"}>
                          ΔV {c.delta_v_total_m_s.toFixed(2)} m/s
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400">
                        <span>{c.maneuver_type}</span>
                        <span>Miss: <strong className="text-white">{c.result_miss_distance_km} km</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Manual Impulse Sandbox */}
            <div className="space-y-2 p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <span className="text-[10px] text-indigo-400 font-bold uppercase flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" /> Custom RTN Burn Sandbox (m/s)
              </span>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[9px] text-slate-400">Radial ΔVr</span>
                  <input
                    type="number"
                    step="0.1"
                    value={customDvR}
                    onChange={(e) => setCustomDvR(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 p-1 rounded text-white"
                  />
                </div>
                <div>
                  <span className="text-[9px] text-slate-400">Along-Track ΔVt</span>
                  <input
                    type="number"
                    step="0.1"
                    value={customDvT}
                    onChange={(e) => setCustomDvT(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 p-1 rounded text-white"
                  />
                </div>
                <div>
                  <span className="text-[9px] text-slate-400">Normal ΔVn</span>
                  <input
                    type="number"
                    step="0.1"
                    value={customDvN}
                    onChange={(e) => setCustomDvN(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 p-1 rounded text-white"
                  />
                </div>
              </div>
              <button
                onClick={handleExecuteCustomBurn}
                className="w-full py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px]"
              >
                Propagate Custom Impulse (RK4 + J2)
              </button>
              {customBurnResult && (
                <div className="p-2 rounded bg-slate-900 border border-indigo-500/30 text-[10px] text-slate-300">
                  Modified Miss: <strong className="text-emerald-400">{customBurnResult.new_miss_distance_km} km</strong> (Gain:{" "}
                  {customBurnResult.clearance_gain_km >= 0 ? "+" : ""}
                  {customBurnResult.clearance_gain_km} km)
                </div>
              )}
            </div>

            {/* Assumptions & Fidelity Disclaimer */}
            <div className="p-2.5 rounded-lg bg-amber-950/25 border border-amber-500/30 text-[10px] text-amber-200/90 space-y-1">
              <div className="font-bold flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-amber-400" /> Simulation Fidelity & Disclaimer
              </div>
              <p>
                Impulsive burn in LVLH/RTN frame propagated via Cowell RK4 (μ + J2). Mathematical simulation only — not flight-ready spacecraft commands.
              </p>
            </div>
          </div>

          {/* Right 3D Trajectory Comparison Arena */}
          <div className="flex-1 relative w-full h-full">
            <Globe3D
              objects={objects}
              selectedObject={objects.find((o) => o.norad_id === selectedAlert.satellite_id) || null}
              onSelectObject={() => {}}
              highlightTrajectory={originalTraj}
              avoidanceTrajectory={modifiedTraj}
              debrisTrajectory={debrisTraj}
              burnPoint={planResult?.optimal_plan?.burn_position_teme || null}
              tcaPoint={planResult?.optimal_plan?.original_pos_at_tca || selectedAlert.satellite_position}
              dynamicSatPos={planResult?.optimal_plan?.satellite_pos_new_tca || null}
              dynamicDebPos={planResult?.optimal_plan?.debris_pos_new_tca || null}
            />

            {/* Orbit Switcher Overlay */}
            <div className="absolute top-4 right-4 glass-panel p-2.5 rounded-xl border border-cyan-500/30 z-10 flex items-center gap-1.5 text-[10px]">
              <span className="text-slate-400 mr-1">VIEW:</span>
              {(["both", "original", "modified"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setOrbitViewMode(m)}
                  className={`px-2 py-1 rounded uppercase font-bold ${
                    orbitViewMode === m
                      ? "bg-cyan-500/30 text-cyan-200 border border-cyan-400/40"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
