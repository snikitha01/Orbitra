import React, { useState } from "react";
import { RiskThresholds, SystemStatus } from "../types/orbitra";
import { refreshLiveCatalog, resetToSampleCatalog } from "../services/api";
import { RefreshCw, Database, AlertTriangle, CheckCircle2, BookOpen } from "lucide-react";

interface SettingsPageProps {
  status: SystemStatus | null;
  thresholds: RiskThresholds;
  onChangeThresholds: (th: RiskThresholds) => void;
  onCatalogUpdated: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  status,
  thresholds,
  onChangeThresholds,
  onCatalogUpdated,
}) => {
  const [selectedGroup, setSelectedGroup] = useState("stations");
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleFetchLive = async () => {
    setFetching(true);
    setFetchMsg(null);
    try {
      const res = await refreshLiveCatalog(selectedGroup);
      if (res.status === "success") {
        setFetchMsg({
          ok: true,
          text: `Retrieved ${res.fetched_count} live GP records from CelesTrak '${selectedGroup}'. Total catalog: ${res.total_catalog_count}.`,
        });
      } else {
        setFetchMsg({
          ok: false,
          text: `Live fetch failed (${res.error}). Retained existing ${res.source} data without fabricating records.`,
        });
      }
      onCatalogUpdated();
    } catch (e: any) {
      setFetchMsg({ ok: false, text: e?.message || "Network error during CelesTrak fetch" });
    } finally {
      setFetching(false);
    }
  };

  const handleResetSample = async () => {
    setFetching(true);
    try {
      await resetToSampleCatalog();
      setFetchMsg({ ok: true, text: "Restored bundled multi-regime verification dataset." });
      onCatalogUpdated();
    } finally {
      setFetching(false);
    }
  };

  return (
    <div className="w-full h-full p-6 font-mono select-none overflow-y-auto space-y-5 text-xs">
      <div className="glass-panel p-5 rounded-xl border border-cyan-500/20">
        <h2 className="text-base font-bold text-white tracking-wider">
          DATA SOURCES, RISK THRESHOLDS & SCIENTIFIC ASSUMPTIONS
        </h2>
        <p className="text-[11px] text-slate-400">
          CELESTRAK GP FEED INTEGRATION · REFERENCE FRAMES · ASTRODYNAMICS MODEL FIDELITY
        </p>
      </div>

      {/* Data Source Status Panel */}
      <div className="glass-panel p-5 rounded-xl border border-cyan-500/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-cyan-400">
            <Database className="w-4 h-4" /> ORBITAL DATA SOURCE STATUS
          </div>
          <span
            className={`px-2.5 py-1 rounded text-[10px] font-bold border ${
              status?.data_source === "CELESTRAK_LIVE"
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-amber-500/20 text-amber-300 border-amber-500/40"
            }`}
          >
            MODE: {status?.data_source || "UNKNOWN"}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-900/70 p-3 rounded-lg border border-slate-800">
          <div>
            <span className="text-[10px] text-slate-400 block">TOTAL TRACKED</span>
            <strong className="text-white text-sm">{status?.total_objects ?? "--"}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">LIVE CELESTRAK</span>
            <strong className="text-emerald-400 text-sm">{status?.live_objects ?? 0}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">BUNDLED SAMPLE</span>
            <strong className="text-amber-300 text-sm">{status?.sample_objects ?? 0}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">LAST REFRESH UTC</span>
            <strong className="text-cyan-300 text-[11px]">
              {status?.last_refresh ? status.last_refresh.substring(0, 19) : "--"}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-cyan-300"
          >
            {(status?.sources_available || ["stations", "active", "weather", "gps", "starlink"]).map(
              (g) => (
                <option key={g} value={g}>
                  CelesTrak GP Group: {g}
                </option>
              )
            )}
          </select>

          <button
            onClick={handleFetchLive}
            disabled={fetching}
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetching ? "animate-spin" : ""}`} />
            {fetching ? "Fetching CelesTrak..." : "Fetch Live CelesTrak TLEs"}
          </button>

          <button
            onClick={handleResetSample}
            disabled={fetching}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            Restore Bundled Sample Catalog
          </button>
        </div>

        {fetchMsg && (
          <div
            className={`p-3 rounded-lg border flex items-center gap-2 ${
              fetchMsg.ok
                ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
                : "bg-red-950/40 border-red-500/40 text-red-300"
            }`}
          >
            {fetchMsg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{fetchMsg.text}</span>
          </div>
        )}
      </div>

      {/* Scientific Assumptions & Reference Frames */}
      <div className="glass-panel p-5 rounded-xl border border-slate-800 space-y-3">
        <h3 className="text-sm font-bold text-cyan-400 flex items-center gap-2">
          <BookOpen className="w-4 h-4" /> SCIENTIFIC METHODOLOGY, REFERENCE FRAMES & LIMITATIONS
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-300 text-[11px] leading-relaxed">
          <div className="space-y-1.5 bg-slate-900/60 p-3.5 rounded-lg border border-slate-800">
            <div className="font-bold text-white">Coordinate Frames & Time Systems</div>
            <ul className="list-disc pl-4 space-y-1 text-slate-400">
              <li>SGP4 native frame: True Equator, Mean Equinox (TEME), kilometers and km/s.</li>
              <li>Earth-fixed conversion: GMST (IAU-82 / Vallado) Z-axis rotation with Coriolis velocity term to ECEF, then Bowring WGS-84 geodetic coordinates.</li>
              <li>Time system: UTC timestamps converted to Julian Date for GMST & SGP4 `jday`.</li>
              <li>Maneuver burns are formulated in the local orbital LVLH/RTN triad (Radial R, Along-Track T, Normal N).</li>
            </ul>
          </div>
          <div className="space-y-1.5 bg-slate-900/60 p-3.5 rounded-lg border border-slate-800">
            <div className="font-bold text-white">Propagators, Risk Scoring & Limitations</div>
            <ul className="list-disc pl-4 space-y-1 text-slate-400">
              <li>Post-maneuver numerical integrator: 4th-order Runge-Kutta Cowell method with Earth central gravity (μ = 398600.4418 km³/s²) and J2 oblateness (1.08262668e-3).</li>
              <li>Atmospheric drag, solar radiation pressure, and third-body perturbations are not included in post-burn RK4 propagation.</li>
              <li>Public TLEs lack state covariance matrices; ORBITRA explicitly reports a Geometric Proximity Screening Score (0–100) unless parametric sigma is enabled.</li>
              <li>ORBITRA is a research & educational simulation platform — never use outputs as certified flight commands.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
