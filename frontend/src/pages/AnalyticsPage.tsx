import React, { useEffect, useState } from "react";
import { ConjunctionAlert, SatelliteItem } from "../types/orbitra";
import {
  fetchAnalyticsMetrics,
  fetchSustainabilityInsights,
  generateMissionReport,
} from "../services/api";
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
import { BarChart3, Download, FileText, Printer } from "lucide-react";

interface AnalyticsPageProps {
  objects: SatelliteItem[];
  alerts: ConjunctionAlert[];
  initialReportTarget?: ConjunctionAlert | null;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  objects,
  alerts,
  initialReportTarget,
}) => {
  const [metrics, setMetrics] = useState<any>(null);
  const [insights, setInsights] = useState<any[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Mission Report Generator state
  const [selectedPairIdx, setSelectedPairIdx] = useState<number>(0);
  const [reportData, setReportData] = useState<any>(null);
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    fetchAnalyticsMetrics().then(setMetrics).catch(console.error);
    fetchSustainabilityInsights().then(setInsights).catch(console.error);
  }, [objects.length]);

  useEffect(() => {
    if (initialReportTarget && alerts.length > 0) {
      const idx = alerts.findIndex(
        (a) =>
          a.satellite_id === initialReportTarget.satellite_id &&
          a.debris_id === initialReportTarget.debris_id
      );
      if (idx >= 0) setSelectedPairIdx(idx);
    }
  }, [initialReportTarget, alerts]);

  const pieData = metrics
    ? [
        { name: "Active Satellites", value: metrics.operational, color: "#06b6d4" },
        { name: "Orbital Debris", value: metrics.debris, color: "#f97316" },
        { name: "Defunct Stages", value: metrics.defunct, color: "#64748b" },
      ]
    : [];

  const handleExportCSV = () => {
    if (!metrics) return;
    const rows = [
      "Region,Total_Objects,Debris_Objects",
      ...metrics.altitude_distribution.map(
        (e: any) => `"${e.region}",${e.count},${e.debris_count}`
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "orbitra_orbital_analytics.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerate12SectionReport = async () => {
    const target = alerts[selectedPairIdx] || alerts[0];
    if (!target) return;
    setReportLoading(true);
    try {
      const rep = await generateMissionReport(
        target.satellite_id,
        target.debris_id,
        target.tca,
        6.0,
        25.0,
        "json"
      );
      setReportData(rep);
    } catch (e) {
      console.error(e);
    } finally {
      setReportLoading(false);
    }
  };

  const handleDownloadHtmlPdfReady = async () => {
    const target = alerts[selectedPairIdx] || alerts[0];
    if (!target) return;
    const html = await generateMissionReport(
      target.satellite_id,
      target.debris_id,
      target.tca,
      6.0,
      25.0,
      "html"
    );
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 400);
    }
  };

  const filteredAltData = (metrics?.altitude_distribution || []).map((row: any) => ({
    region: row.region,
    count: categoryFilter === "DEBRIS" ? row.debris_count : row.count,
  }));

  return (
    <div className="w-full h-full flex flex-col font-mono select-none overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white tracking-wider flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" /> ANALYTICS, SUSTAINABILITY & MISSION REPORTS
          </h2>
          <p className="text-[11px] text-slate-400">
            ORBITAL POPULATION METRICS · CSV EXPORT · 12-SECTION SCIENTIFIC MISSION REPORTS
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-cyan-300"
          >
            <option value="ALL">All Tracked Objects</option>
            <option value="DEBRIS">Debris Only</option>
          </select>
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <span className="text-[10px] text-slate-400">CATALOG OBJECTS</span>
          <p className="text-2xl font-bold text-cyan-400 mt-1">{metrics?.total_objects ?? "--"}</p>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-orange-500/20">
          <span className="text-[10px] text-slate-400">DEBRIS FRAGMENTS</span>
          <p className="text-2xl font-bold text-orange-400 mt-1">{metrics?.debris ?? "--"}</p>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-red-500/20">
          <span className="text-[10px] text-slate-400">KESSLER RISK INDEX</span>
          <p className="text-2xl font-bold text-red-400 mt-1">{metrics?.kessler_risk_index ?? "--"} / 100</p>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-emerald-500/20">
          <span className="text-[10px] text-slate-400">SIMULATIONS LOGGED</span>
          <p className="text-2xl font-bold text-emerald-400 mt-1">
            {metrics?.maneuver_stats?.total_simulations ?? 0}
          </p>
          <span className="text-[10px] text-slate-400">
            Avg ΔV: {metrics?.maneuver_stats?.avg_delta_v_m_s ?? 0} m/s
          </span>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <h3 className="text-xs font-bold text-cyan-400 mb-3">POPULATION BY ALTITUDE REGIME</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredAltData}>
                <XAxis dataKey="region" tick={{ fill: "#94a3b8", fontSize: 9 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#0ea5e9", fontSize: 10 }} />
                <Bar dataKey="count" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20">
          <h3 className="text-xs font-bold text-cyan-400 mb-3">OBJECT STATUS COMPOSITION</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                  dataKey="value"
                  label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {pieData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 12-Section Mission Report Generator */}
      <div className="glass-panel p-5 rounded-xl border border-emerald-500/30 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
              <FileText className="w-4 h-4" /> CONJUNCTION & AVOIDANCE MISSION REPORT GENERATOR
            </h3>
            <p className="text-[11px] text-slate-400">
              Produces all 12 scientific assessment sections with exportable Print-to-PDF layout.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedPairIdx}
              onChange={(e) => setSelectedPairIdx(Number(e.target.value))}
              className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-cyan-300"
            >
              {alerts.map((a, i) => (
                <option key={i} value={i}>
                  {a.satellite_name} vs {a.debris_name} ({a.miss_distance_km} km)
                </option>
              ))}
            </select>
            <button
              onClick={handleGenerate12SectionReport}
              disabled={reportLoading || alerts.length === 0}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
            >
              {reportLoading ? "Compiling..." : "Preview 12-Section Report"}
            </button>
            <button
              onClick={handleDownloadHtmlPdfReady}
              disabled={alerts.length === 0}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Export / Print PDF
            </button>
          </div>
        </div>

        {reportData && (
          <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3 text-xs">
            <div className="flex justify-between text-[11px] border-b border-slate-800 pb-2">
              <span className="text-cyan-400 font-bold">REPORT ID: {reportData.report_id}</span>
              <span className="text-slate-400">Generated: {reportData.generated_at_utc}</span>
            </div>
            <p className="text-[11px] text-amber-300 bg-amber-950/30 p-2 rounded border border-amber-500/30">
              {reportData.disclaimer}
            </p>
            <div>
              <h4 className="font-bold text-white mb-1">1. Executive Summary</h4>
              <p className="text-slate-300 leading-relaxed">{reportData.sections["1_executive_summary"]}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <h4 className="font-bold text-white mb-1">6. Risk Methodology</h4>
                <p className="text-slate-400">
                  {reportData.sections["6_risk_assessment_methodology"].risk_level} ·{" "}
                  {reportData.sections["6_risk_assessment_methodology"].probability_methodology}
                </p>
              </div>
              <div>
                <h4 className="font-bold text-white mb-1">11. Delta-V Calculation</h4>
                <p className="text-emerald-300">
                  RTN: [{reportData.sections["11_delta_v_calculation"].rtn_components_m_s?.join(", ")}] m/s · Total:{" "}
                  {reportData.sections["11_delta_v_calculation"].total_magnitude_m_s} m/s
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Space Sustainability Insights */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
          SPACE SUSTAINABILITY INSIGHTS
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {insights.map((ins, idx) => (
            <div key={idx} className="glass-panel p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">{ins.title}</span>
                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300">
                  {ins.severity}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{ins.summary}</p>
              <div className="pt-2 border-t border-slate-800 text-[10px] text-cyan-400 font-semibold">
                Action: {ins.recommendation}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
