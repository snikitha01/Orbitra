import React, { useState } from "react";
import { ConjunctionAlert, SatelliteItem, SystemEvent, SystemStatus } from "../types/orbitra";
import { Globe3D } from "../components/globe/Globe3D";
import { ObjectDetailPanel } from "../components/panels/ObjectDetailPanel";
import {
  ShieldAlert,
  ArrowUpRight,
  TrendingUp,
  RefreshCw,
  Activity,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

interface MissionControlProps {
  objects: SatelliteItem[];
  alerts: ConjunctionAlert[];
  events: SystemEvent[];
  status: SystemStatus | null;
  selectedObject: SatelliteItem | null;
  onSelectObject: (obj: SatelliteItem | null) => void;
  onNavigateToConjunction: (alert: ConjunctionAlert) => void;
  onNavigateToAvoidance: (alert: ConjunctionAlert) => void;
  onRefreshData: () => void;
}

export const MissionControl: React.FC<MissionControlProps> = ({
  objects,
  alerts,
  events,
  status,
  selectedObject,
  onSelectObject,
  onNavigateToConjunction,
  onNavigateToAvoidance,
  onRefreshData,
}) => {
  const [showOperational, setShowOperational] = useState(true);
  const [showDefunct, setShowDefunct] = useState(true);
  const [showDebris, setShowDebris] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);
  const [chartTab, setChartTab] = useState<"altitude" | "inclination" | "risk">("altitude");

  const activeSats = objects.filter((o) => o.category !== "DEBRIS" && o.status === "OPERATIONAL").length;
  const defunctSats = objects.filter((o) => o.category !== "DEBRIS" && o.status === "DEFUNCT").length;
  const debrisCount = objects.filter((o) => o.category === "DEBRIS").length;
  const highPriorityCount = alerts.filter(
    (a) => a.risk_level === "CRITICAL" || a.risk_level === "HIGH"
  ).length;

  const altData = [
    { label: "<500", count: objects.filter((o) => (o.altitude_km || 0) < 500).length },
    {
      label: "500-800",
      count: objects.filter((o) => (o.altitude_km || 0) >= 500 && (o.altitude_km || 0) < 800).length,
    },
    {
      label: "800-2k",
      count: objects.filter((o) => (o.altitude_km || 0) >= 800 && (o.altitude_km || 0) < 2000).length,
    },
    { label: ">2k", count: objects.filter((o) => (o.altitude_km || 0) >= 2000).length },
  ];

  const incData = [
    {
      label: "0-30°",
      count: objects.filter((o) => (o.orbital_elements?.inclination_deg || 0) < 30).length,
    },
    {
      label: "30-60°",
      count: objects.filter(
        (o) =>
          (o.orbital_elements?.inclination_deg || 0) >= 30 &&
          (o.orbital_elements?.inclination_deg || 0) < 60
      ).length,
    },
    {
      label: "60-95°",
      count: objects.filter(
        (o) =>
          (o.orbital_elements?.inclination_deg || 0) >= 60 &&
          (o.orbital_elements?.inclination_deg || 0) < 95
      ).length,
    },
    {
      label: ">95°",
      count: objects.filter((o) => (o.orbital_elements?.inclination_deg || 0) >= 95).length,
    },
  ];

  const riskData = [
    { label: "CRIT", count: alerts.filter((a) => a.risk_level === "CRITICAL").length },
    { label: "HIGH", count: alerts.filter((a) => a.risk_level === "HIGH").length },
    { label: "MOD", count: alerts.filter((a) => a.risk_level === "MODERATE").length },
    { label: "LOW", count: alerts.filter((a) => a.risk_level === "LOW").length },
  ];

  const activeChartData =
    chartTab === "altitude" ? altData : chartTab === "inclination" ? incData : riskData;

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden font-mono select-none">
      {/* Top Mission Telemetry Strip */}
      <header className="px-5 py-3 glass-panel border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 z-10 shrink-0">
        <div className="flex items-center gap-4">
          <div>
            <h2 className="text-sm font-bold text-white tracking-wider">MISSION CONTROL</h2>
            <p className="text-[10px] text-slate-400">
              SOURCE: <span className="text-cyan-300 font-semibold">{status?.data_source || "SAMPLE"}</span>
              {" · "}
              LIVE: {status?.live_objects ?? 0} | SAMPLE: {status?.sample_objects ?? objects.length}
            </p>
          </div>

          {/* Category Toggle Pills */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/70 p-1 rounded-lg border border-slate-800 text-[10px]">
            <button
              onClick={() => setShowOperational(!showOperational)}
              className={`px-2 py-1 rounded font-semibold ${
                showOperational
                  ? "bg-cyan-500/25 text-cyan-300 border border-cyan-400/40"
                  : "text-slate-500"
              }`}
            >
              Active ({activeSats})
            </button>
            <button
              onClick={() => setShowDefunct(!showDefunct)}
              className={`px-2 py-1 rounded font-semibold ${
                showDefunct
                  ? "bg-blue-500/25 text-blue-300 border border-blue-400/40"
                  : "text-slate-500"
              }`}
            >
              Defunct ({defunctSats})
            </button>
            <button
              onClick={() => setShowDebris(!showDebris)}
              className={`px-2 py-1 rounded font-semibold ${
                showDebris
                  ? "bg-orange-500/25 text-orange-300 border border-orange-400/40"
                  : "text-slate-500"
              }`}
            >
              Debris ({debrisCount})
            </button>
            <button
              onClick={() => setShowOrbits(!showOrbits)}
              className={`px-2 py-1 rounded font-semibold ${
                showOrbits
                  ? "bg-indigo-500/25 text-indigo-300 border border-indigo-400/40"
                  : "text-slate-500"
              }`}
            >
              Orbits
            </button>
          </div>
        </div>

        {/* Live KPI Strip */}
        <div className="flex items-center gap-4 text-[11px]">
          <div className="text-right">
            <span className="text-[9px] text-slate-400 block">TRACKED</span>
            <span className="font-bold text-cyan-400">{objects.length}</span>
          </div>
          <div className="h-6 w-px bg-slate-800" />
          <div className="text-right">
            <span className="text-[9px] text-slate-400 block">CONJUNCTIONS</span>
            <span className="font-bold text-amber-400">{alerts.length}</span>
          </div>
          <div className="h-6 w-px bg-slate-800" />
          <div className="text-right">
            <span className="text-[9px] text-slate-400 block">HIGH/CRIT</span>
            <span className="font-bold text-red-400">{highPriorityCount}</span>
          </div>
          <button
            onClick={onRefreshData}
            title="Re-query Catalog & Screening"
            className="p-2 rounded-lg bg-slate-900 hover:bg-cyan-950 border border-cyan-500/30 text-cyan-400"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main 3D Globe Workspace */}
      <div className="relative flex-1 w-full h-full">
        <Globe3D
          objects={objects}
          selectedObject={selectedObject}
          onSelectObject={(obj) => onSelectObject(obj)}
          showOperational={showOperational}
          showDefunct={showDefunct}
          showDebris={showDebris}
          showOrbits={showOrbits}
        />

        {selectedObject && (
          <ObjectDetailPanel
            object={selectedObject}
            onClose={() => onSelectObject(null)}
          />
        )}

        {/* Bottom Intelligence Dock */}
        <div className="absolute bottom-4 left-4 right-4 grid grid-cols-1 lg:grid-cols-12 gap-3 pointer-events-none z-10">
          {/* Active Conjunction Screening Alerts */}
          <div className="lg:col-span-5 glass-panel rounded-xl p-3.5 pointer-events-auto border border-red-500/30">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-red-400 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> TOP CONJUNCTION ALERTS
              </span>
              <span className="text-[9px] text-slate-400">36H SCREENING</span>
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {alerts.length === 0 ? (
                <p className="text-[11px] text-slate-500 py-2">No conjunctions within screening radius.</p>
              ) : (
                alerts.slice(0, 3).map((alert, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-lg bg-slate-900/85 border border-slate-800 hover:border-red-500/40 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold truncate">
                        <span className="text-cyan-400 truncate">{alert.satellite_name}</span>
                        <span className="text-slate-500">↔</span>
                        <span className="text-orange-400 truncate">{alert.debris_name}</span>
                        <span
                          className={`px-1 rounded text-[9px] ${
                            alert.risk_level === "CRITICAL" || alert.risk_level === "HIGH"
                              ? "bg-red-500/20 text-red-300 border border-red-500/40"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {alert.risk_level}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Miss <strong className="text-red-400">{alert.miss_distance_km} km</strong> · Rel-V{" "}
                        {alert.relative_speed_km_s} km/s · TCA {alert.tca.substring(11, 16)} UTC
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onNavigateToConjunction(alert)}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200"
                      >
                        Sim
                      </button>
                      <button
                        onClick={() => onNavigateToAvoidance(alert)}
                        className="px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-[10px] text-white font-bold flex items-center gap-0.5"
                      >
                        Avoid <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Orbital Activity Charts (Switchable) */}
          <div className="lg:col-span-4 glass-panel rounded-xl p-3.5 pointer-events-auto border border-cyan-500/20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-cyan-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" /> ORBITAL ACTIVITY
              </span>
              <div className="flex gap-1 text-[9px]">
                {(["altitude", "inclination", "risk"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setChartTab(t)}
                    className={`px-1.5 py-0.5 rounded uppercase ${
                      chartTab === t
                        ? "bg-cyan-500/25 text-cyan-300 border border-cyan-500/40"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeChartData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 9 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#0ea5e9",
                      fontSize: 10,
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {activeChartData.map((_, i) => (
                      <Cell
                        key={i}
                        fill={
                          chartTab === "risk"
                            ? i <= 1
                              ? "#ef4444"
                              : "#f59e0b"
                            : i === 1
                            ? "#f97316"
                            : "#0ea5e9"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Recent Events Feed */}
          <div className="lg:col-span-3 glass-panel rounded-xl p-3.5 pointer-events-auto border border-slate-700/60">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-cyan-400" /> RECENT EVENTS
              </span>
              <span className="text-[9px] text-slate-400">LOG</span>
            </div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1 text-[10px]">
              {events.length === 0 ? (
                <p className="text-slate-500">System nominal. Screen or simulate to record events.</p>
              ) : (
                events.slice(0, 5).map((ev) => (
                  <div key={ev.id} className="p-1.5 rounded bg-slate-900/75 border border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <span className="text-cyan-300 font-semibold truncate">{ev.title}</span>
                      {ev.is_demo && (
                        <span className="text-[8px] px-1 rounded bg-amber-500/20 text-amber-300">
                          DEMO
                        </span>
                      )}
                    </div>
                    <div className="text-slate-400 truncate">{ev.details}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
