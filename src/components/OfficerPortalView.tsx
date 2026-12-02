import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Send,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PILLAR_META, formatRupiah } from '../lib/assets';
import {
  ConsultationMessage,
  ConsultationRecord,
  DailyReport,
  PillarType,
  UserProfile,
} from '../types';
import { PosterScheduleView } from './PosterScheduleView';

interface OfficerPortalViewProps {
  user: UserProfile;
  onRefreshNotifications: () => Promise<void>;
}

interface MemberScheduleSummary {
  id: number;
  username: string;
  focus_pillar: PillarType;
  onboarding_completed: boolean;
  initialized_by_officer: boolean;
  customized_by_user: boolean;
}

interface OfficerOverview {
  queue: DailyReport[];
  consultations: ConsultationRecord[];
  membersForSchedule?: MemberScheduleSummary[];
  stats: {
    pendingCount: number;
    verifiedCount: number;
    rejectedCount: number;
    memberCount: number;
  };
}

export const OfficerPortalView: React.FC<OfficerPortalViewProps> = ({
  user,
  onRefreshNotifications,
}) => {
  const [data, setData] = useState<OfficerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all'>('pending');
  const [notesMap, setNotesMap] = useState<Record<number, string>>({});
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');

  // Consultation chat for Ahli Gizi / Petugas
  const [activeConsult, setActiveConsult] = useState<ConsultationRecord | null>(null);
  const [messages, setMessages] = useState<ConsultationMessage[]>([]);
  const [replyDraft, setReplyDraft] = useState('');
  const [selectedScheduleMemberId, setSelectedScheduleMemberId] = useState<number | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<OfficerOverview>('/api/officer/overview');
      setData(res);
      if (res.consultations.length > 0 && !activeConsult) {
        setActiveConsult(res.consultations[0]);
      }
      if (res.membersForSchedule && res.membersForSchedule.length > 0 && !selectedScheduleMemberId) {
        setSelectedScheduleMemberId(res.membersForSchedule[0].id);
      }
    } catch (err: any) {
      setFeedback(err.message || 'Gagal memuat portal petugas.');
    } finally {
      setLoading(false);
    }
  }, [activeConsult, selectedScheduleMemberId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadMessages = useCallback(async (consultationId: number) => {
    const res = await apiRequest<{ messages: ConsultationMessage[] }>(
      `/api/consultations/${consultationId}/messages`
    );
    setMessages(res.messages);
  }, []);

  useEffect(() => {
    if (activeConsult) {
      loadMessages(activeConsult.id);
    }
  }, [activeConsult, loadMessages]);

  const handleVerify = async (reportId: number, decision: 'approve' | 'reject') => {
    setProcessingId(reportId);
    setFeedback('');
    try {
      await apiRequest('/api/officer/verify', {
        method: 'POST',
        body: JSON.stringify({
          report_id: reportId,
          decision,
          note: notesMap[reportId] || '',
        }),
      });
      setFeedback(
        decision === 'approve'
          ? 'Laporan berhasil diverifikasi valid. Streak & Health Bar anggota diperbarui secara atomik.'
          : 'Laporan ditolak. Denda virtual diterapkan dan streak anggota direset secara atomik.'
      );
      await loadOverview();
      await onRefreshNotifications();
    } catch (err: any) {
      setFeedback(err.message || 'Gagal memproses verifikasi.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConsult || !replyDraft.trim()) return;
    await apiRequest(`/api/consultations/${activeConsult.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content: replyDraft }),
    });
    setReplyDraft('');
    await loadMessages(activeConsult.id);
  };

  const filteredQueue = (data?.queue || []).filter((item) =>
    statusFilter === 'pending' ? item.status === 'pending' : true
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 space-y-8">
      <div className="border-b border-[#e4e2de] pb-5">
        <h1 className="font-display text-3xl font-semibold text-[#1b1c1a]">
          {user.role === 'petugas' ? 'Portal Petugas' : 'Portal Ahli Gizi'}
        </h1>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-[#c6c8b8] bg-[#f5f3ef] px-4 py-3 text-sm text-[#1b1c1a]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs font-semibold text-[#56642b] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Stats Strip */}
      {data && (
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5">
            <p className="text-xs text-[#76786b]">Antrean Menunggu</p>
            <p className="mt-1 font-display text-3xl font-semibold text-[#b45309] tabular-nums">
              {data.stats.pendingCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5">
            <p className="text-xs text-[#76786b]">Laporan Valid</p>
            <p className="mt-1 font-display text-3xl font-semibold text-[#56642b] tabular-nums">
              {data.stats.verifiedCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5">
            <p className="text-xs text-[#76786b]">Laporan Ditolak</p>
            <p className="mt-1 font-display text-3xl font-semibold text-[#8b4c50] tabular-nums">
              {data.stats.rejectedCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5">
            <p className="text-xs text-[#76786b]">Anggota Terdaftar</p>
            <p className="mt-1 font-display text-3xl font-semibold text-[#1b1c1a] tabular-nums">
              {data.stats.memberCount}
            </p>
          </div>
        </section>
      )}

      {loading ? (
        <div className="h-56 rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-6" />
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Verification Queue (for Petugas) */}
          {user.role === 'petugas' && (
            <section className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#56642b]" />
                  <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                    Antrean Pemeriksaan Bukti Harian
                  </h2>
                </div>
                <div className="inline-flex rounded-xl border border-[#e4e2de] bg-[#f5f3ef] p-1">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('pending')}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                      statusFilter === 'pending'
                        ? 'bg-[#56642b] text-white'
                        : 'text-[#46483c]'
                    }`}
                  >
                    Menunggu
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                      statusFilter === 'all'
                        ? 'bg-[#56642b] text-white'
                        : 'text-[#46483c]'
                    }`}
                  >
                    Semua
                  </button>
                </div>
              </div>

              {filteredQueue.length === 0 ? (
                <div className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-8 text-center">
                  <ClipboardCheck className="mx-auto h-7 w-7 text-[#76786b]" />
                  <p className="mt-2 text-sm font-medium text-[#1b1c1a]">
                    Tidak ada antrean
                  </p>
                </div>
              ) : (
                filteredQueue.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efeeea] pb-3">
                      <div>
                        <p className="text-sm font-semibold text-[#1b1c1a]">
                          @{item.username}{' '}
                          <span className="text-xs font-normal text-[#76786b]">
                            · {PILLAR_META[item.pillar].label} · {item.report_date}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#46483c] tabular-nums">
                          Health Bar: {item.health_bar}% · Streak: {item.streak_days} hari · Tarif Denda:{' '}
                          {formatRupiah(item.penalty_rate || 0)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          item.status === 'verified'
                            ? 'text-[#56642b]'
                            : item.status === 'rejected'
                              ? 'text-[#8b4c50]'
                              : 'text-[#b45309]'
                        }`}
                      >
                        {item.status === 'verified'
                          ? 'Terverifikasi'
                          : item.status === 'rejected'
                            ? 'Ditolak'
                            : 'Menunggu'}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4">
                      {item.photo_url && (
                        <img
                          src={item.photo_url}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-28 w-full sm:w-36 rounded-xl object-cover border border-[#e4e2de] shrink-0"
                        />
                      )}
                      <div className="flex-1 space-y-1.5">
                        <h3 className="font-display text-lg font-semibold text-[#1b1c1a]">
                          {item.title}
                        </h3>
                        <p className="text-xs font-mono-tabular text-[#56642b] font-semibold">
                          {item.metric_unit === 'sesi'
                            ? 'Story Aktivitas'
                            : `Capaian: ${item.metric_value} ${item.metric_unit}`}
                        </p>
                        {item.notes && (
                          <p className="text-xs text-[#46483c]">{item.notes}</p>
                        )}
                      </div>
                    </div>

                    {item.status === 'pending' && (
                      <div className="space-y-3 border-t border-[#efeeea] pt-3">
                        <input
                          type="text"
                          value={notesMap[item.id] || ''}
                          onChange={(e) =>
                            setNotesMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Catatan verifikasi petugas (opsional)..."
                          className="w-full rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3 py-2 text-xs focus:border-[#56642b] focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={processingId === item.id}
                            onClick={() => handleVerify(item.id, 'approve')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#56642b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3e4c16] disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Verifikasi Valid (+Streak)</span>
                          </button>
                          <button
                            type="button"
                            disabled={processingId === item.id}
                            onClick={() => handleVerify(item.id, 'reject')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#8b4c50]/40 bg-[#ffffff] px-4 py-2 text-xs font-semibold text-[#8b4c50] hover:bg-[#ffdada]/40 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Tolak (Terapkan Denda)</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))
              )}
            </section>
          )}

          {/* Nutritionist Consultations Panel */}
          <section
            className={`${
              user.role === 'petugas' ? 'lg:col-span-5' : 'lg:col-span-12'
            } rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-6 space-y-4`}
          >
            <div className="flex items-center justify-between border-b border-[#efeeea] pb-3">
              <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                Sesi Konsultasi
              </h2>
              <Stethoscope className="h-5 w-5 text-[#56642b]" />
            </div>

            {!data || data.consultations.length === 0 ? (
              <div className="rounded-xl bg-[#fbf9f5] p-6 text-center text-xs text-[#76786b]">
                Belum ada sesi konsultasi.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <div className="md:col-span-5 space-y-2">
                  {data.consultations.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveConsult(c)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        activeConsult?.id === c.id
                          ? 'border-[#56642b] bg-[#eef3df]'
                          : 'border-[#efeeea] bg-[#fbf9f5]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#1b1c1a]">
                        @{c.client_username}
                      </p>
                      <p className="mt-0.5 text-xs text-[#46483c] line-clamp-2">
                        {c.topic}
                      </p>
                      <p className="mt-1 text-[11px] font-mono-tabular text-[#56642b]">
                        Biaya: {formatRupiah(c.fee_paid)}
                      </p>
                    </button>
                  ))}
                </div>

                {activeConsult && (
                  <div className="md:col-span-7 flex flex-col justify-between rounded-xl border border-[#efeeea] bg-[#fbf9f5] p-4 space-y-3">
                    <div className="border-b border-[#e4e2de] pb-2">
                      <p className="text-xs font-semibold text-[#1b1c1a]">
                        Klien @{activeConsult.client_username}
                      </p>
                      <p className="text-[11px] text-[#76786b] tabular-nums">
                        Health Bar: {activeConsult.health_bar}% · Streak:{' '}
                        {activeConsult.streak_days} hari
                      </p>
                    </div>

                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                      {messages.map((m) => {
                        const isMe = m.sender_id === user.id;
                        return (
                          <div
                            key={m.id}
                            className={`rounded-xl px-3 py-2 text-xs ${
                              isMe
                                ? 'ml-6 bg-[#56642b] text-white'
                                : 'mr-6 border border-[#e4e2de] bg-[#ffffff] text-[#1b1c1a]'
                            }`}
                          >
                            <p className="text-[10px] font-semibold opacity-80">
                              {m.sender_label}
                            </p>
                            <p className="mt-0.5">{m.content}</p>
                          </div>
                        );
                      })}
                    </div>

                    <form onSubmit={handleSendReply} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Berikan saran gizi atau balasan..."
                        className="flex-1 rounded-xl border border-[#e4e2de] bg-[#ffffff] px-3 py-2 text-xs focus:border-[#56642b] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#56642b] text-white cursor-pointer"
                        aria-label="Kirim balasan"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Initial Schedule Setup Section for Petugas (Responsibility only at the beginning) */}
      {user.role === 'petugas' && data && data.membersForSchedule && (
        <section className="rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#efeeea] pb-4">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-5 w-5 text-[#56642b]" />
              <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                Jadwal Awal Anggota
              </h2>
            </div>

            {data.membersForSchedule.length > 0 && (
              <select
                value={selectedScheduleMemberId || ''}
                onChange={(e) => setSelectedScheduleMemberId(Number(e.target.value))}
                className="rounded-xl border border-[#c6c8b8] bg-[#fbf9f5] px-3.5 py-2 text-xs font-semibold text-[#1b1c1a]"
              >
                {data.membersForSchedule.map((m) => (
                  <option key={m.id} value={m.id}>
                    @{m.username} —{' '}
                    {m.customized_by_user
                      ? 'Sudah dikelola mandiri pengguna'
                      : m.initialized_by_officer
                        ? 'Jadwal awal sudah disiapkan'
                        : 'Belum diatur petugas'}
                  </option>
                ))}
              </select>
            )}
          </div>

          {data.membersForSchedule.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#76786b]">
              Belum ada anggota yang terdaftar.
            </p>
          ) : (
            (() => {
              const selectedMember = data.membersForSchedule.find(
                (m) => m.id === selectedScheduleMemberId
              );
              if (!selectedMember) return null;
              return (
                <PosterScheduleView
                  user={user}
                  targetUserId={selectedMember.id}
                  targetUsername={selectedMember.username}
                  officerMode
                  lockedByUser={selectedMember.customized_by_user}
                  onScheduleSaved={loadOverview}
                />
              );
            })()
          )}
        </section>
      )}
    </div>
  );
};
