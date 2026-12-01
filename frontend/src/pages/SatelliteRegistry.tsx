import React, { useState } from "react";
import { SatelliteItem } from "../types/orbitra";
import { Search, Filter, Compass, Radio, ExternalLink } from "lucide-react";

interface RegistryProps {
  objects: SatelliteItem[];
  onSelectObject: (obj: SatelliteItem) => void;
  title?: string;
  defaultFilter?: "ALL" | "SATELLITE" | "DEBRIS";
}

export const SatelliteRegistry: React.FC<RegistryProps> = ({
  objects,
  onSelectObject,
  title = "SATELLITE & DEBRIS CATALOG REGISTRY",
  defaultFilter = "ALL"
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>(defaultFilter);

  const filtered = objects.filter((o) => {
    if (categoryFilter === "SATELLITE" && o.category === "DEBRIS") return false;
    if (categoryFilter === "DEBRIS" && o.category !== "DEBRIS") return false;
    if (
      searchTerm &&
      !o.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !String(o.norad_id).includes(searchTerm)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="w-full h-full flex flex-col font-mono select-none overflow-hidden p-6 space-y-4">
      {/* Top Controls */}
      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 flex flex-col md:flex-row items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white tracking-wider">{title}</h2>
          <p className="text-[11px] text-slate-400">
            NORAD TWO-LINE ELEMENT (TLE) REAL-TIME ORBITAL INVENTORY
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Search Bar */}
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search Name or NORAD ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-900/80 border border-slate-700 pl-9 pr-3 py-1.5 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Filter Dropdown */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg text-xs text-cyan-300 focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            <option value="SATELLITE">Operational Satellites</option>
            <option value="DEBRIS">Space Debris</option>
          </select>
        </div>
      </div>

      {/* Catalog Table */}
      <div className="flex-1 glass-panel rounded-xl border border-cyan-500/20 overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-900/90 sticky top-0 text-[10px] text-cyan-400 border-b border-cyan-500/20 uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">NORAD ID</th>
                <th className="py-3 px-4">Object Name</th>
                <th className="py-3 px-4">Designator</th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4">Altitude</th>
                <th className="py-3 px-4">Velocity</th>
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4">Inclination</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {filtered.map((obj) => {
                const isDebris = obj.category === "DEBRIS";
                return (
                  <tr
                    key={obj.norad_id}
                    onClick={() => onSelectObject(obj)}
                    className="hover:bg-cyan-500/10 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-bold text-slate-200">{obj.norad_id}</td>
                    <td className="py-2.5 px-4 font-semibold text-white flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isDebris ? "bg-orange-500 shadow-sm shadow-orange-500" : "bg-cyan-400 shadow-sm shadow-cyan-400"
                        }`}
                      />
                      {obj.name}
                    </td>
                    <td className="py-2.5 px-4 text-slate-400">{obj.intl_designator || "N/A"}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isDebris
                            ? "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                            : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                        }`}
                      >
                        {obj.category}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">{obj.altitude_km?.toFixed(1) || "--"} km</td>
                    <td className="py-2.5 px-4">{obj.velocity_km_s?.toFixed(2) || "--"} km/s</td>
                    <td className="py-2.5 px-4">{obj.orbital_elements?.period_minutes.toFixed(1) || "--"} min</td>
                    <td className="py-2.5 px-4">{obj.orbital_elements?.inclination_deg.toFixed(1) || "--"}°</td>
                    <td className="py-2.5 px-4 text-right">
                      <button className="text-cyan-400 hover:text-cyan-200">
                        <ExternalLink className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
