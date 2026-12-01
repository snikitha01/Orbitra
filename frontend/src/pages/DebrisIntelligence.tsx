import React, { useEffect, useState } from "react";
import { SatelliteItem } from "../types/orbitra";
import { fetchAnalyticsMetrics } from "../services/api";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Search, Compass, GitCompare, ExternalLink } from "lucide-react";

interface DebrisIntelligenceProps {
  objects: SatelliteItem[];
  onSelectObject: (obj: SatelliteItem) => void;
}

export const DebrisIntelligence: React.FC<DebrisIntelligenceProps> = ({
  objects,
  onSelectObject,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "DEBRIS" | "OPERATIONAL" | "DEFUNCT">("ALL");
  const [maxAltFilter, setMaxAltFilter] = useState<number>(40000);
  const [minIncFilter, setMinIncFilter] = useState<number>(0);
  const [metrics, setMetrics] = useState<any>(null);
  const [compareA, setCompareA] = useState<number>(objects[0]?.norad_id ?? 25544);
  const [compareB, setCompareB] = useState<number>(
    objects.find((o) => o.category === "DEBRIS")?.norad_id ?? 43013
  );

  useEffect(() => {
    fetchAnalyticsMetrics().then(setMetrics).catch(console.error);
  }, [objects.length]);

  const filtered = objects.filter((o) => {
    if (typeFilter === "DEBRIS" && o.category !== "DEBRIS") return false;
    if (typeFilter === "OPERATIONAL" && (o.category === "DEBRIS" || o.status !== "OPERATIONAL"))
      return false;
    if (typeFilter === "DEFUNCT" && o.status !== "DEFUNCT") return false;
    if ((o.altitude_km ?? 0) > maxAltFilter) return false;
    if ((o.orbital_elements?.inclination_deg ?? 0) < minIncFilter) return false;
    if (
      searchTerm &&
      !o.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !String(o.norad_id).includes(searchTerm)
    ) {
      return false;
    }
    return true;
  });

  const objA = objects.find((o) => o.norad_id === compareA);
  const objB = objects.find((o) => o.norad_id === compareB);
  const COLORS = ["#06b6d4", "#f97316", "#3b82f6", "#a855f7", "#10b981", "#eab308"];

  return (
    <div className="w-full h-full flex flex-col font-mono select-none overflow-y-auto p-5 space-y-5">
      {/* Header & Multi-Parameter Filters */}
      <div className="glass-panel p-4 rounded-xl border border-orange-500/25 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-wider flex items-center gap-2">
              <Compass className="w-5 h-5 text-orange-400" /> DEBRIS INTELLIGENCE & CATALOG ANALYTICS
            </h2>
            <p className="text-[11px] text-slate-400">
              ORBITAL POPULATION CHARACTERIZATION · MULTI-REGIME FILTERING & OBJECT COMPARISON
            </p>
          </div>
          <div className="text-[11px] text-slate-300">
            Showing <strong className="text-cyan-400">{filtered.length}</strong> / {objects.length} catalog objects
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="NORAD ID or Name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 pl-8 pr-3 py-1.5 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg text-xs text-cyan-300"
          >
            <option value="ALL">All Classifications</option>
            <option value="DEBRIS">Debris Only</option>
            <option value="OPERATIONAL">Operational Satellites</option>
            <option value="DEFUNCT">All Defunct Bodies</option>
          </select>
          <div className="bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Max Alt: {maxAltFilter} km</span>
            <input
              type="range"
              min={500}
              max={40000}
              step={500}
              value={maxAltFilter}
              onChange={(e) => setMaxAltFilter(Number(e.target.value))}
              className="w-24 accent-cyan-400"
            />
          </div>
          <div className="bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Min Inc: {minIncFilter}°</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={minIncFilter}
              onChange={(e) => setMinIncFilter(Number(e.target.value))}
              className="w-24 accent-orange-400"
            />
          </div>
        </div>
      </div>

      {/* 5 Analytical Visualizations */}
      {metrics && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="glass-panel p-4 rounded-xl border border-slate-800">
            <h3 className="text-[11px] font-bold text-orange-400 mb-2">1. DEBRIS VS TOTAL BY ALTITUDE</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.altitude_distribution}>
                  <XAxis dataKey="region" tick={{ fill: "#94a3b8", fontSize: 8 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#f97316", fontSize: 10 }} />
                  <Bar dataKey="count" name="Total" fill="#0ea5e9" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="debris_count" name="Debris" fill="#f97316" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel p-4 rounded-xl border border-slate-800">
            <h3 className="text-[11px] font-bold text-cyan-400 mb-2">2. INCLINATION DISTRIBUTION</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.inclination_distribution}>
                  <XAxis dataKey="band" tick={{ fill: "#94a3b8", fontSize: 8 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#0ea5e9", fontSize: 10 }} />
                  <Bar dataKey="count" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel p-4 rounded-xl border border-slate-800">
            <h3 className="text-[11px] font-bold text-violet-400 mb-2">3. ECCENTRICITY PROFILE</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.eccentricity_distribution}>
                  <XAxis dataKey="band" tick={{ fill: "#94a3b8", fontSize: 8 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 9 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#a855f7", fontSize: 10 }} />
                  <Bar dataKey="count" fill="#a855f7" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel p-4 rounded-xl border border-slate-800">
            <h3 className="text-[11px] font-bold text-emerald-400 mb-2">4. POPULATION BY CATEGORY</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={metrics.category_breakdown}
                    dataKey="count"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={58}
                    label={({ name, value }: any) => `${name}: ${value}`}
                  >
                    {metrics.category_breakdown.map((_: any, i: number) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", fontSize: 10 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 5. Side-by-Side Object Parameter Comparison */}
          <div className="md:col-span-2 glass-panel p-4 rounded-xl border border-cyan-500/25 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold text-cyan-400 flex items-center gap-1.5">
                <GitCompare className="w-4 h-4" /> 5. SIDE-BY-SIDE ORBITAL PARAMETER COMPARISON
              </h3>
              <div className="flex items-center gap-2 text-[11px]">
                <select
                  value={compareA}
                  onChange={(e) => setCompareA(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-cyan-300"
                >
                  {objects.map((o) => (
                    <option key={o.norad_id} value={o.norad_id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <span className="text-slate-500">vs</span>
                <select
                  value={compareB}
                  onChange={(e) => setCompareB(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-orange-300"
                >
                  {objects.map((o) => (
                    <option key={o.norad_id} value={o.norad_id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {objA && objB && (
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-left">
                    <th className="py-1.5">Parameter</th>
                    <th className="py-1.5 text-cyan-300">{objA.name}</th>
                    <th className="py-1.5 text-orange-300">{objB.name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  <tr>
                    <td className="py-1 text-slate-400">NORAD / Designator</td>
                    <td>{objA.norad_id} ({objA.intl_designator})</td>
                    <td>{objB.norad_id} ({objB.intl_designator})</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-400">Regime / Status</td>
                    <td>{objA.regime} · {objA.status}</td>
                    <td>{objB.regime} · {objB.status}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-400">Altitude / Velocity</td>
                    <td>{objA.altitude_km?.toFixed(1)} km · {objA.velocity_km_s?.toFixed(2)} km/s</td>
                    <td>{objB.altitude_km?.toFixed(1)} km · {objB.velocity_km_s?.toFixed(2)} km/s</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-400">Inclination / Eccentricity</td>
                    <td>{objA.orbital_elements?.inclination_deg}° · {objA.orbital_elements?.eccentricity}</td>
                    <td>{objB.orbital_elements?.inclination_deg}° · {objB.orbital_elements?.eccentricity}</td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-400">Apogee / Perigee</td>
                    <td>{objA.orbital_elements?.apogee_alt_km} / {objA.orbital_elements?.perigee_alt_km} km</td>
                    <td>{objB.orbital_elements?.apogee_alt_km} / {objB.orbital_elements?.perigee_alt_km} km</td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Filtered Objects Table */}
      <div className="glass-panel rounded-xl border border-slate-800 overflow-hidden">
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-900/95 sticky top-0 text-[10px] text-cyan-400 border-b border-cyan-500/20 uppercase">
              <tr>
                <th className="py-2.5 px-3">NORAD</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Category / Status</th>
                <th className="py-2.5 px-3">Alt (km)</th>
                <th className="py-2.5 px-3">Inc (°)</th>
                <th className="py-2.5 px-3">Eccentricity</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.map((o) => (
                <tr
                  key={o.norad_id}
                  onClick={() => onSelectObject(o)}
                  className="hover:bg-cyan-500/10 cursor-pointer"
                >
                  <td className="py-2 px-3 font-bold text-slate-200">{o.norad_id}</td>
                  <td className="py-2 px-3 text-white font-semibold">{o.name}</td>
                  <td className="py-2 px-3">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] ${
                        o.category === "DEBRIS"
                          ? "bg-orange-500/20 text-orange-300"
                          : o.status === "DEFUNCT"
                          ? "bg-blue-500/20 text-blue-300"
                          : "bg-cyan-500/20 text-cyan-300"
                      }`}
                    >
                      {o.category} · {o.status}
                    </span>
                  </td>
                  <td className="py-2 px-3">{o.altitude_km?.toFixed(1)}</td>
                  <td className="py-2 px-3">{o.orbital_elements?.inclination_deg.toFixed(2)}</td>
                  <td className="py-2 px-3">{o.orbital_elements?.eccentricity.toFixed(5)}</td>
                  <td className="py-2 px-3 text-[10px] text-slate-400">{o.source}</td>
                  <td className="py-2 px-3 text-right text-cyan-400">
                    <ExternalLink className="w-3.5 h-3.5 inline" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
