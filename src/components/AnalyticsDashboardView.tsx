import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Moon,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PILLAR_META, formatRupiah } from '../lib/assets';
import { exportAnalyticsToExcel, exportAnalyticsToPDF } from '../lib/exports';
import { AnalyticsPayload, AnalyticsPeriod, UserProfile } from '../types';

interface AnalyticsDashboardViewProps {
  user: UserProfile;
}

export const AnalyticsDashboardView: React.FC<AnalyticsDashboardViewProps> = ({
  user: _user,
}) => {
  const [period, setPeriod] = useState<AnalyticsPeriod>('mingguan');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportNotice, setExportNotice] = useState('');

  const loadAnalytics = useCallback(async (selectedPeriod: AnalyticsPeriod) => {
    setLoading(true);
    setError('');
    try {
      const payload = await apiRequest<AnalyticsPayload>(
        `/api/analytics?period=${selectedPeriod}`
      );
      setData(payload);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data analitik.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(period);
  }, [period, loadAnalytics]);

  const periodLabels: { id: AnalyticsPeriod; label: string }[] = [
    { id: 'harian', label: 'Harian' },
    { id: 'mingguan', label: 'Mingguan' },
    { id: 'bulanan', label: 'Bulanan' },
  ];

  const handleExportPDF = () => {
    if (!data) return;
    exportAnalyticsToPDF(data.user, data);
    setExportNotice('Dokumen PDF laporan analitik berhasil diunduh.');
  };

  const handleExportExcel = () => {
    if (!data) return;
    exportAnalyticsToExcel(data.user, data);
    setExportNotice('Spreadsheet Excel (.xlsx) riwayat laporan berhasil diunduh.');
  };

  const buildPhysicalPath = (points: { minutes: number }[]) => {
    if (points.length === 0)
      return { line: '', area: '', coords: [] as { x: number; y: number; val: number }[] };
    const width = 460;
    const height = 130;
    const padX = 24;
    const padY = 18;
    const maxVal = Math.max(60, ...points.map((p) => p.minutes));

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? width / 2
          : padX + (idx / (points.length - 1)) * (width - padX * 2);
      const y = height - padY - (p.minutes / maxVal) * (height - padY * 2);
      return { x, y, val: p.minutes };
    });

    if (coords.length === 1) {
      return {
        line: `M ${coords[0].x - 20} ${coords[0].y} L ${coords[0].x + 20} ${coords[0].y}`,
        area: '',
        coords,
      };
    }

    let line = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const curr = coords[i];
      const next = coords[i + 1];
      const cx = (curr.x + next.x) / 2;
      line += ` C ${cx} ${curr.y}, ${cx} ${next.y}, ${next.x} ${next.y}`;
    }
    const area = `${line} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

    return { line, area, coords };
  };

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 space-y-7">
      {/* Header + Period Switcher & Export Pills */}
      <div className="flex flex-wrap items-center justify-between gap-5">
        <h1 className="font-display text-3xl font-semibold text-[#1b1c1a] sm:text-4xl">
          Analitik Kesehatan
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-full bg-[#f5f3ef] p-1 shadow-xs">
            {periodLabels.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPeriod(item.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  period === item.id
                    ? 'bg-[#56642b] text-white shadow-xs'
                    : 'text-[#46483c] hover:text-[#1b1c1a]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!data}
            onClick={handleExportPDF}
            className="inline-flex items-center gap-2 rounded-full bg-[#ffffff] px-4 py-2 text-xs font-semibold text-[#1b1c1a] shadow-sm hover:bg-[#f5f3ef] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <FileText className="h-4 w-4 text-[#8b4c50]" />
            <span>Ekspor PDF</span>
          </button>

          <button
            type="button"
            disabled={!data}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-full bg-[#56642b] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#3e4c16] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Ekspor Excel</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="flex items-center justify-between gap-3 rounded-[1.5rem] bg-[#d9eaa3] px-5 py-3 text-xs font-semibold text-[#161f00]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {exportNotice}
          </span>
          <button
            type="button"
            onClick={() => setExportNotice('')}
            className="underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-[1.5rem] bg-[#ffdada] px-5 py-3.5 text-sm text-[#380b10]">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-80 rounded-[2rem] bg-[#f5f3ef] p-7 shadow-sm"
            >
              <div className="h-4 w-44 rounded-full bg-[#e4e2de]" />
              <div className="mt-6 h-48 rounded-[1.5rem] bg-[#fbf9f5]" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* 4-Card Samsung Health Style Bento Matrix */}
          <section className="grid grid-cols-1 gap-7 lg:grid-cols-2">
            {/* CARD 1: Grafik Konsistensi Harian */}
            <article className="rounded-[2rem] bg-[#f5f3ef] p-7 shadow-sm flex flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d9eaa3] px-3 py-1 text-[11px] font-semibold text-[#161f00]">
                    <Award className="h-3.5 w-3.5" />
                    Konsistensi
                  </span>
                  <h2 className="mt-2 font-display text-2xl font-semibold text-[#1b1c1a]">
                    Grafik Konsistensi Harian
                  </h2>
                </div>
                <span className="font-mono-tabular text-lg font-bold text-[#56642b]">
                  {data.summary.overallConsistency}%
                </span>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-12 items-center rounded-[1.5rem] bg-[#fbf9f5] p-5">
                {/* Donut Ring */}
                <div className="sm:col-span-5 flex flex-col items-center justify-center">
                  <div className="relative flex h-36 w-36 items-center justify-center">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="transparent"
                        stroke="#efeeea"
                        strokeWidth="12"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="transparent"
                        stroke="#56642b"
                        strokeWidth="12"
                        strokeLinecap="round"
                        strokeDasharray="301.6"
                        strokeDashoffset={
                          301.6 - (301.6 * data.summary.overallConsistency) / 100
                        }
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-display text-2xl font-bold text-[#1b1c1a] tabular-nums">
                        {data.summary.overallConsistency}%
                      </span>
                      <span className="text-[11px] text-[#76786b]">Skor Periode</span>
                    </div>
                  </div>
                </div>

                {/* 4 Pillar Breakdown Bars */}
                <div className="sm:col-span-7 space-y-3">
                  {(['diet', 'exercise', 'sleep', 'water'] as const).map((pillar) => {
                    const pct = data.consistencyByPillar[pillar];
                    const meta = PILLAR_META[pillar];
                    return (
                      <div key={pillar}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#1b1c1a]">{meta.label}</span>
                          <span className="font-mono-tabular text-[#46483c]">{pct}%</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#efeeea]">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: meta.accentColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3 Inner Metric Tiles + Daily Bar Strip */}
              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-3.5 text-center">
                  <p className="text-[11px] text-[#76786b]">Total Laporan</p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#1b1c1a] tabular-nums">
                    {data.summary.totalReports}
                  </p>
                </div>
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-3.5 text-center">
                  <p className="text-[11px] text-[#76786b]">Terverifikasi</p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#56642b] tabular-nums">
                    {data.summary.verifiedCount}
                  </p>
                </div>
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-3.5 text-center">
                  <p className="text-[11px] text-[#76786b]">Pelanggaran</p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#8b4c50] tabular-nums">
                    {data.summary.rejectedCount}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-[1.25rem] bg-[#fbf9f5] p-4">
                <p className="mb-2 text-[11px] font-semibold text-[#76786b]">
                  Capaian Harian ({period})
                </p>
                <div className="flex items-end gap-2 h-14">
                  {data.dailyConsistencyTrend.map((d, idx) => (
                    <div key={idx} className="flex flex-1 flex-col items-center gap-1 h-full justify-end">
                      <div className="w-full rounded-t-full bg-[#efeeea] flex items-end h-10 overflow-hidden">
                        <div
                          className="w-full rounded-t-full bg-[#56642b] transition-all"
                          style={{ height: `${Math.max(8, d.score)}%` }}
                          title={`${d.label}: ${d.score}%`}
                        />
                      </div>
                      <span className="text-[10px] text-[#76786b] truncate max-w-full tabular-nums">
                        {d.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </article>

            {/* CARD 2: Grafik Tren Tidur */}
            <article className="rounded-[2rem] bg-[#f5f3ef] p-7 shadow-sm flex flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffd7ef] px-3 py-1 text-[11px] font-semibold text-[#470e38]">
                    <Moon className="h-3.5 w-3.5" />
                    Tidur
                  </span>
                  <h2 className="mt-2 font-display text-2xl font-semibold text-[#1b1c1a]">
                    Grafik Tren Tidur
                  </h2>
                </div>
                <div className="text-right">
                  <span className="font-display text-2xl font-bold text-[#8a4778] tabular-nums">
                    {data.summary.avgSleepHours} jam
                  </span>
                  <p className="text-[11px] text-[#76786b]">rata-rata</p>
                </div>
              </div>

              <div className="mt-6 rounded-[1.5rem] bg-[#fbf9f5] p-5">
                <div className="relative h-48 flex flex-col justify-end">
                  <div
                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#8a4778]/50 flex justify-end"
                    style={{
                      bottom: `${Math.min(92, (data.user.target_sleep_hours / 10) * 100)}%`,
                    }}
                  >
                    <span className="rounded-full bg-[#ffd7ef] px-2 py-0.5 -mt-3 text-[10px] font-semibold text-[#470e38] tabular-nums">
                      Target {data.user.target_sleep_hours} jam
                    </span>
                  </div>

                  <div className="flex items-end gap-2.5 h-44 pt-4">
                    {data.sleepTrend.map((s, idx) => {
                      const heightPct = Math.min(100, (s.hours / 10) * 100);
                      const metTarget = s.hours >= s.target;
                      return (
                        <div key={idx} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                          <span className="text-[10px] font-mono-tabular text-[#46483c]">
                            {s.hours > 0 ? `${s.hours}j` : '-'}
                          </span>
                          <div className="w-full max-w-[34px] flex-1 rounded-t-2xl bg-[#efeeea] flex items-end overflow-hidden">
                            <div
                              className="w-full rounded-t-2xl transition-all"
                              style={{
                                height: `${s.hours > 0 ? Math.max(10, heightPct) : 4}%`,
                                backgroundColor: s.hours === 0 ? '#e4e2de' : metTarget ? '#8a4778' : '#c084b0',
                              }}
                            />
                          </div>
                          <span className="text-[10px] text-[#76786b] truncate max-w-full tabular-nums">
                            {s.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-4">
                  <p className="text-[11px] text-[#76786b]">Target Sirkadian</p>
                  <p className="mt-1 font-display text-lg font-semibold text-[#1b1c1a] tabular-nums">
                    {data.user.target_sleep_hours} jam / malam
                  </p>
                </div>
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-4">
                  <p className="text-[11px] text-[#76786b]">Hari Memenuhi Target</p>
                  <p className="mt-1 font-display text-lg font-semibold text-[#8a4778] tabular-nums">
                    {data.sleepTrend.filter((s) => s.hours >= s.target && s.hours > 0).length} hari
                  </p>
                </div>
              </div>
            </article>

            {/* CARD 3: Grafik Progres Fisik */}
            <article className="rounded-[2rem] bg-[#f5f3ef] p-7 shadow-sm flex flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fef3c7] px-3 py-1 text-[11px] font-semibold text-[#78350f]">
                    <Activity className="h-3.5 w-3.5" />
                    Fisik
                  </span>
                  <h2 className="mt-2 font-display text-2xl font-semibold text-[#1b1c1a]">
                    Grafik Progres Fisik
                  </h2>
                </div>
                <div className="text-right">
                  <span className="font-display text-2xl font-bold text-[#56642b] tabular-nums">
                    {data.summary.avgActiveMins} mnt
                  </span>
                  <p className="text-[11px] text-[#76786b]">rata-rata/hari</p>
                </div>
              </div>

              <div className="mt-6 rounded-[1.5rem] bg-[#fbf9f5] p-5">
                {(() => {
                  const chart = buildPhysicalPath(data.physicalTrend);
                  return (
                    <div className="w-full">
                      <svg
                        viewBox="0 0 460 140"
                        className="w-full h-40 overflow-visible"
                        role="img"
                        aria-label="Grafik Progres Fisik"
                      >
                        <defs>
                          <linearGradient id="physicalGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#56642b" stopOpacity="0.28" />
                            <stop offset="100%" stopColor="#56642b" stopOpacity="0.02" />
                          </linearGradient>
                        </defs>
                        {[25, 65, 105].map((yLine) => (
                          <line
                            key={yLine}
                            x1="20"
                            y1={yLine}
                            x2="440"
                            y2={yLine}
                            stroke="#efeeea"
                            strokeWidth="1"
                          />
                        ))}
                        {chart.area && <path d={chart.area} fill="url(#physicalGrad)" />}
                        {chart.line && (
                          <path
                            d={chart.line}
                            fill="none"
                            stroke="#56642b"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                        )}
                        {chart.coords.map((pt, i) => (
                          <g key={i}>
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r="4"
                              fill="#ffffff"
                              stroke="#56642b"
                              strokeWidth="2.5"
                            />
                            {pt.val > 0 && (
                              <text
                                x={pt.x}
                                y={pt.y - 9}
                                textAnchor="middle"
                                fontSize="9"
                                fill="#46483c"
                              >
                                {pt.val}m
                              </text>
                            )}
                          </g>
                        ))}
                      </svg>
                      <div className="mt-1 flex justify-between px-3 text-[10px] text-[#76786b] tabular-nums">
                        {data.physicalTrend.map((p, idx) => (
                          <span key={idx}>{p.label}</span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-3.5 text-center">
                  <p className="text-[11px] text-[#76786b]">Target Harian</p>
                  <p className="mt-1 font-display text-lg font-semibold text-[#1b1c1a] tabular-nums">
                    {data.user.target_exercise_mins} mnt
                  </p>
                </div>
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-3.5 text-center">
                  <p className="text-[11px] text-[#76786b]">Estimasi Kalori</p>
                  <p className="mt-1 font-display text-lg font-semibold text-[#b45309] tabular-nums">
                    {data.physicalTrend.reduce((acc, p) => acc + p.calories, 0).toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-3.5 text-center">
                  <p className="text-[11px] text-[#76786b]">Estimasi Langkah</p>
                  <p className="mt-1 font-display text-lg font-semibold text-[#56642b] tabular-nums">
                    {data.physicalTrend.reduce((acc, p) => acc + p.steps, 0).toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
            </article>

            {/* CARD 4: Grafik Health-to-Wealth */}
            <article className="rounded-[2rem] bg-[#f5f3ef] p-7 shadow-sm flex flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffdada] px-3 py-1 text-[11px] font-semibold text-[#380b10]">
                    <Wallet className="h-3.5 w-3.5" />
                    Komitmen
                  </span>
                  <h2 className="mt-2 font-display text-2xl font-semibold text-[#1b1c1a]">
                    Grafik Health-to-Wealth
                  </h2>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-[#56642b] font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#56642b]" /> Disiplin
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#8b4c50] font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#8b4c50]" /> Denda
                  </span>
                </div>
              </div>

              {/* 2 Summary Cards */}
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-4">
                  <p className="text-[11px] text-[#76786b]">Status Denda Virtual</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#8b4c50] tabular-nums">
                    {formatRupiah(data.user.penalty_balance)}
                  </p>
                </div>
                <div className="rounded-[1.25rem] bg-[#fbf9f5] p-4">
                  <p className="text-[11px] text-[#76786b]">Tabungan Sehat Akumulasi</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#56642b] tabular-nums">
                    {formatRupiah(data.user.healthy_savings)}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-[1.5rem] bg-[#fbf9f5] p-5">
                <div className="grid grid-cols-4 gap-4 items-end h-36 pt-2">
                  {(() => {
                    const maxPenalty = Math.max(
                      data.user.penalty_rate,
                      ...data.healthToWealth.map((h) => h.penaltyAmount)
                    );
                    return data.healthToWealth.map((bucket, idx) => {
                      const discHeight = Math.max(8, bucket.disciplinePct);
                      const penHeight =
                        bucket.penaltyAmount > 0
                          ? Math.max(14, Math.round((bucket.penaltyAmount / maxPenalty) * 100))
                          : 6;
                      return (
                        <div key={idx} className="flex flex-col items-center gap-2 h-full justify-end">
                          <div className="flex items-end gap-2 w-full justify-center flex-1">
                            <div className="flex flex-col items-center justify-end h-full w-6">
                              <span className="text-[10px] font-mono-tabular text-[#56642b] mb-1">
                                {bucket.disciplinePct}%
                              </span>
                              <div
                                className="w-full rounded-t-full bg-[#56642b] transition-all"
                                style={{ height: `${discHeight}%` }}
                              />
                            </div>
                            <div className="flex flex-col items-center justify-end h-full w-6">
                              <span className="text-[10px] font-mono-tabular text-[#8b4c50] mb-1">
                                {bucket.penaltyAmount > 0
                                  ? `${Math.round(bucket.penaltyAmount / 1000)}rb`
                                  : '0'}
                              </span>
                              <div
                                className="w-full rounded-t-full transition-all"
                                style={{
                                  height: `${penHeight}%`,
                                  backgroundColor:
                                    bucket.penaltyAmount > 0 ? '#8b4c50' : '#efeeea',
                                }}
                              />
                            </div>
                          </div>
                          <span className="text-[11px] font-medium text-[#46483c]">
                            {bucket.label}
                          </span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[1.25rem] bg-[#ffffff] px-4 py-3 text-xs text-[#46483c] tabular-nums">
                <span>
                  Deposit Komitmen Tersisa:{' '}
                  <strong className="text-[#1b1c1a]">
                    {formatRupiah(data.user.commitment_deposit)}
                  </strong>
                </span>
                <span className="text-[#56642b] font-semibold">
                  Perlindungan Komitmen Aktif
                </span>
              </div>
            </article>
          </section>

          {/* Report Table for Selected Period */}
          <section className="rounded-[2rem] bg-[#ffffff] p-6 sm:p-7 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold text-[#1b1c1a]">
                Riwayat ({periodLabels.find((p) => p.id === period)?.label})
              </h2>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#f5f3ef] px-4 py-1.5 text-xs font-semibold text-[#46483c]">
                <TrendingUp className="h-4 w-4 text-[#56642b]" />
                <span className="tabular-nums">{data.reports.length} catatan</span>
              </div>
            </div>

            {data.reports.length === 0 ? (
              <div className="rounded-[1.5rem] bg-[#f5f3ef] p-8 text-center">
                <p className="text-sm font-semibold text-[#1b1c1a]">
                  Belum ada laporan
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#efeeea] text-[#76786b]">
                      <th className="py-3 pr-4 font-semibold">Tanggal</th>
                      <th className="py-3 pr-4 font-semibold">Pilar</th>
                      <th className="py-3 pr-4 font-semibold">Aktivitas</th>
                      <th className="py-3 pr-4 font-semibold">Capaian</th>
                      <th className="py-3 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeeea]">
                    {data.reports.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3.5 pr-4 font-mono-tabular text-[#46483c]">
                          {r.report_date}
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-[#1b1c1a]">
                          {PILLAR_META[r.pillar].label}
                        </td>
                        <td className="py-3.5 pr-4 text-[#1b1c1a]">{r.title}</td>
                        <td className="py-3.5 pr-4 font-mono-tabular text-[#46483c]">
                          {r.metric_unit === 'sesi' ? 'Story' : `${r.metric_value} ${r.metric_unit}`}
                        </td>
                        <td className="py-3.5 text-right font-semibold">
                          <span
                            className={`rounded-full px-3 py-1 text-[11px] ${
                              r.status === 'verified'
                                ? 'bg-[#d9eaa3] text-[#161f00]'
                                : r.status === 'rejected'
                                  ? 'bg-[#ffdada] text-[#380b10]'
                                  : 'bg-[#fef3c7] text-[#78350f]'
                            }`}
                          >
                            {r.status === 'verified'
                              ? 'Terverifikasi'
                              : r.status === 'rejected'
                                ? 'Ditolak (Denda)'
                                : 'Menunggu'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
