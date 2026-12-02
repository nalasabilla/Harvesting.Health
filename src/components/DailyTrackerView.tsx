import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Heart,
  Image as ImageIcon,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  CheckSquare,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PILLAR_META, formatRupiah } from '../lib/assets';
import {
  CommitmentTransaction,
  DailyChecklistEntry,
  DailyReport,
  PillarType,
  UserProfile,
  UserSchedule,
} from '../types';

interface DailyTrackerViewProps {
  user: UserProfile;
  today: string;
  todayReports: DailyReport[];
  recentReports: DailyReport[];
  transactions: CommitmentTransaction[];
  schedule: UserSchedule | null;
  todayChecklist: DailyChecklistEntry[];
  onRefresh: () => Promise<void>;
  onOpenPolaroid: () => void;
  onOpenSchedule: () => void;
  quickModalSignal?: number;
}

const PILLAR_ICONS: Record<PillarType, React.FC<{ className?: string }>> = {
  diet: Utensils,
  water: Droplets,
  exercise: Flame,
  sleep: BedDouble,
};

export const DailyTrackerView: React.FC<DailyTrackerViewProps> = ({
  user,
  today,
  todayReports,
  recentReports,
  transactions,
  schedule,
  todayChecklist,
  onRefresh,
  onOpenPolaroid,
  onOpenSchedule,
  quickModalSignal = 0,
}) => {
  const [checklist, setChecklist] = useState<DailyChecklistEntry[]>(todayChecklist);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [submittingChecklist, setSubmittingChecklist] = useState(false);

  // Optional photo & note for daily verification submission
  const [showOptionalAttachment, setShowOptionalAttachment] = useState(false);
  const [optionalPhoto, setOptionalPhoto] = useState('');
  const [optionalNote, setOptionalNote] = useState('');

  // Instagram-Story live camera modal
  const [modalPillar, setModalPillar] = useState<PillarType | null>(null);
  const [storyCaption, setStoryCaption] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'unavailable'>('starting');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [evaluatingPenalty, setEvaluatingPenalty] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  useEffect(() => {
    setChecklist(todayChecklist);
  }, [todayChecklist]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user', isCancelled?: () => boolean) => {
      stopCamera();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('unavailable');
        return;
      }
      setCameraState('starting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode } },
          audio: false,
        });
        if (isCancelled?.()) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('live');
      } catch {
        if (!isCancelled?.()) {
          setCameraState('unavailable');
        }
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    let cancelled = false;
    if (modalPillar && !photoPreview) {
      startCamera(facingMode, () => cancelled);
    } else {
      stopCamera();
    }
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [modalPillar, photoPreview, facingMode, startCamera, stopCamera]);

  const openStoryModal = (pillar: PillarType) => {
    setModalPillar(pillar);
    setStoryCaption('');
    setPhotoPreview('');
  };

  const closeStoryModal = () => {
    stopCamera();
    setModalPillar(null);
    setPhotoPreview('');
    setStoryCaption('');
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || cameraState !== 'live' || video.videoWidth === 0) {
      nativeCameraInputRef.current?.click();
      return;
    }
    const maxW = 1080;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setPhotoPreview(canvas.toDataURL('image/jpeg', 0.88));
    stopCamera();
  };

  useEffect(() => {
    if (quickModalSignal > 0) {
      openStoryModal(user.focus_pillar || 'exercise');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickModalSignal]);

  const handleToggleSlot = async (item: DailyChecklistEntry) => {
    const nextChecked = !item.is_checked;
    setTogglingKey(item.slot_key);
    setChecklist((prev) =>
      prev.map((c) =>
        c.slot_key === item.slot_key
          ? {
              ...c,
              is_checked: nextChecked,
              checked_at: nextChecked ? new Date().toISOString() : null,
            }
          : c
      )
    );

    try {
      const res = await apiRequest<{ checklist: DailyChecklistEntry[] }>(
        '/api/checklists/toggle',
        {
          method: 'POST',
          body: JSON.stringify({
            check_date: today,
            slot_key: item.slot_key,
            pillar: item.pillar,
            scheduled_time: item.scheduled_time,
            label: item.label,
            is_checked: nextChecked,
          }),
        }
      );
      setChecklist(res.checklist);
    } catch (err: any) {
      setFeedbackMsg(err.message || 'Gagal memperbarui centang jadwal.');
      await onRefresh();
    } finally {
      setTogglingKey(null);
    }
  };

  const handleSubmitChecklist = async (specificPillar?: PillarType) => {
    setSubmittingChecklist(true);
    setFeedbackMsg('');
    try {
      const res = await apiRequest<{ ok: boolean; submittedCount: number }>(
        '/api/checklists/submit-day',
        {
          method: 'POST',
          body: JSON.stringify({
            check_date: today,
            pillar: specificPillar || undefined,
            optional_photo_url: optionalPhoto || undefined,
            note: optionalNote || undefined,
          }),
        }
      );
      setFeedbackMsg(`${res.submittedCount} pilar dikirim ke petugas.`);
      setOptionalPhoto('');
      setOptionalNote('');
      setShowOptionalAttachment(false);
      await onRefresh();
    } catch (err: any) {
      setFeedbackMsg(err.message || 'Gagal mengirim checklist.');
    } finally {
      setSubmittingChecklist(false);
    }
  };

  const handleOptionalFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setter(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPillar) return;
    setSubmitting(true);
    const caption = storyCaption.trim();
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          pillar: modalPillar,
          title: caption || `Story ${PILLAR_META[modalPillar].label}`,
          notes: caption,
          photo_url: photoPreview || null,
          report_date: today,
        }),
      });
      closeStoryModal();
      setFeedbackMsg('Story berhasil dikirim.');
      await onRefresh();
    } catch (err: any) {
      setFeedbackMsg(err.message || 'Gagal mengirim story.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateMissedTarget = async () => {
    setEvaluatingPenalty(true);
    try {
      await apiRequest('/api/commitment/evaluate-penalty', {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Target harian terlewat.',
        }),
      });
      setFeedbackMsg(
        user.penalty_rate === 0
          ? 'Streak direset & Health Bar berkurang.'
          : `Denda ${formatRupiah(user.penalty_rate)} tercatat. Streak direset.`
      );
      await onRefresh();
    } catch (err: any) {
      setFeedbackMsg(err.message || 'Gagal memproses evaluasi.');
    } finally {
      setEvaluatingPenalty(false);
    }
  };

  const checkedCount = checklist.filter((c) => c.is_checked).length;
  const totalSlots = checklist.length;
  const getPillarTodayReport = (pillar: PillarType) =>
    todayReports.find((r) => r.pillar === pillar);

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 space-y-7">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-full bg-[#f5f3ef] px-5 py-3 shadow-xs">
        <div className="flex items-center gap-2.5 text-xs font-medium text-[#46483c]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#d9eaa3] text-[#161f00]">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span>
            <strong className="text-[#1b1c1a]">@{user.username}</strong> ·{' '}
            <span className="tabular-nums">
              {checkedCount}/{totalSlots} selesai · {today}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSchedule}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] px-4 py-1.5 text-xs font-semibold text-[#56642b] shadow-xs hover:bg-[#d9eaa3]/60 transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Jadwal</span>
          </button>
          <button
            type="button"
            onClick={handleSimulateMissedTarget}
            disabled={evaluatingPenalty}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] px-4 py-1.5 text-xs font-semibold text-[#8b4c50] shadow-xs hover:bg-[#ffdada] transition-colors cursor-pointer"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{evaluatingPenalty ? 'Memproses...' : 'Uji Denda'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackMsg && (
        <div className="flex items-center justify-between gap-4 rounded-[1.5rem] bg-[#d9eaa3]/60 px-5 py-3 text-xs font-semibold text-[#161f00] shadow-xs">
          <span>{feedbackMsg}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg('')}
            className="rounded-full bg-[#ffffff]/80 px-3 py-1 text-[11px] font-semibold text-[#56642b] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Top Row: 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
        {/* Health Bar */}
        <div className="rounded-[2rem] bg-[#ffffff] p-6 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#d9eaa3]/70 text-[#56642b]">
                <Heart className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-[#46483c]">Health Bar</span>
            </div>
            <span className="font-mono-tabular text-xl font-semibold text-[#56642b]">
              {user.health_bar}%
            </span>
          </div>
          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#f5f3ef]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                user.health_bar >= 70
                  ? 'bg-[#56642b]'
                  : user.health_bar >= 40
                    ? 'bg-[#b45309]'
                    : 'bg-[#8b4c50]'
              }`}
              style={{ width: `${user.health_bar}%` }}
            />
          </div>
        </div>

        {/* Streak */}
        <div className="rounded-[2rem] bg-[#ffffff] p-6 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fef3c7] text-[#b45309]">
                <Flame className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-[#46483c]">Streak</span>
            </div>
            <span className="rounded-full bg-[#f5f3ef] px-2.5 py-0.5 text-[11px] font-semibold text-[#46483c]">
              {user.streak_days > 0 ? 'Aktif' : 'Hari 0'}
            </span>
          </div>
          <div className="mt-3 font-display text-4xl font-semibold text-[#1b1c1a] tabular-nums">
            {user.streak_days} <span className="text-lg font-normal text-[#76786b]">Hari</span>
          </div>
        </div>

        {/* Denda Komitmen */}
        <div className="rounded-[2rem] bg-[#ffffff] p-6 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ffdada] text-[#8b4c50]">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-[#46483c]">Denda Komitmen</span>
            </div>
            <span className="text-[11px] font-medium text-[#76786b] tabular-nums">
              {user.penalty_rate === 0 ? 'Tanpa Denda' : formatRupiah(user.penalty_rate)}
            </span>
          </div>
          <div className="mt-3 font-display text-3xl font-semibold text-[#8b4c50] tabular-nums">
            {formatRupiah(user.penalty_balance)}
          </div>
          {user.penalty_rate > 0 && (
            <p className="mt-1 text-[11px] text-[#76786b] tabular-nums">
              Deposit {formatRupiah(user.commitment_deposit)} · Tabungan{' '}
              {formatRupiah(user.healthy_savings)}
            </p>
          )}
        </div>

        {/* Jadwal & Story Shortcut */}
        <button
          type="button"
          onClick={onOpenSchedule}
          className="rounded-[2rem] bg-[#56642b] p-6 text-left text-white shadow-md hover:bg-[#3e4c16] transition-colors flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-[#d9eaa3]">
              <CalendarDays className="h-4.5 w-4.5" />
            </span>
            <span className="rounded-full bg-[#d9eaa3] px-3 py-1 text-[11px] font-semibold text-[#161f00]">
              Edit & Print
            </span>
          </div>
          <h2 className="mt-4 font-display text-2xl font-semibold">Jadwal Rutin</h2>
        </button>
      </section>

      {/* Main Section: Time-Slotted Daily Checklist */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-3xl font-semibold text-[#1b1c1a]">
            Checklist Hari Ini
          </h1>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openStoryModal('exercise')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#fef3c7] px-4 py-2.5 text-xs font-semibold text-[#78350f] hover:bg-[#fde68a] transition-colors cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Story Aktivitas</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOptionalAttachment(!showOptionalAttachment)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f3ef] px-4 py-2.5 text-xs font-semibold text-[#46483c] hover:bg-[#efeeea] transition-colors cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5 text-[#56642b]" />
              <span>{showOptionalAttachment ? 'Tutup Foto' : 'Foto (Opsional)'}</span>
            </button>

            <button
              type="button"
              disabled={submittingChecklist || checkedCount === 0}
              onClick={() => handleSubmitChecklist()}
              className="inline-flex items-center gap-2 rounded-full bg-[#56642b] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#3e4c16] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {submittingChecklist
                  ? 'Mengirim...'
                  : `Ajukan Verifikasi (${checkedCount}/${totalSlots})`}
              </span>
            </button>
          </div>
        </div>

        {/* Optional Photo & Reflection Drawer */}
        {showOptionalAttachment && (
          <div className="rounded-[1.75rem] border border-[#e4e2de] bg-[#ffffff] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#1b1c1a]">Foto & Catatan Opsional</p>
              <button
                type="button"
                onClick={onOpenPolaroid}
                className="text-xs font-semibold text-[#56642b] underline cursor-pointer"
              >
                Polaroid Recap
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[#c6c8b8] bg-[#fbf9f5] px-4 py-4 text-xs font-semibold text-[#46483c] hover:bg-[#f5f3ef]">
                  <Upload className="h-4 w-4 text-[#56642b]" />
                  <span>{optionalPhoto ? 'Ganti Foto' : 'Pilih Foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleOptionalFile(e, setOptionalPhoto)}
                    className="hidden"
                  />
                </label>
                {optionalPhoto && (
                  <img
                    src={optionalPhoto}
                    alt="Lampiran"
                    className="mt-2 h-28 w-full rounded-xl object-cover"
                  />
                )}
              </div>
              <textarea
                rows={3}
                value={optionalNote}
                onChange={(e) => setOptionalNote(e.target.value)}
                placeholder="Catatan singkat..."
                className="w-full rounded-2xl bg-[#fbf9f5] border border-[#e4e2de] px-4 py-3 text-xs focus:border-[#56642b] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* 4 Pillar Checklist Cards */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {(['diet', 'water', 'exercise', 'sleep'] as PillarType[]).map((pillar) => {
            const meta = PILLAR_META[pillar];
            const Icon = PILLAR_ICONS[pillar];
            const slots = checklist.filter((c) => c.pillar === pillar);
            const doneSlots = slots.filter((s) => s.is_checked).length;
            const report = getPillarTodayReport(pillar);

            const statusBadge = !report
              ? { label: 'Belum Diajukan', cls: 'bg-[#f5f3ef] text-[#46483c]' }
              : report.status === 'verified'
                ? { label: 'Terverifikasi', cls: 'bg-[#d9eaa3] text-[#161f00]' }
                : report.status === 'rejected'
                  ? { label: 'Ditolak', cls: 'bg-[#ffdada] text-[#380b10]' }
                  : { label: 'Menunggu', cls: 'bg-[#fef3c7] text-[#78350f]' };

            return (
              <article
                key={pillar}
                className="rounded-[2rem] bg-[#ffffff] p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#f5f3ef]">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eef3df] text-[#56642b]">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                          {pillar === 'diet'
                            ? 'Jadwal Makan'
                            : pillar === 'water'
                              ? 'Jadwal Minum Air'
                              : pillar === 'exercise'
                                ? 'Olahraga'
                                : 'Tidur'}
                        </h2>
                        <p className="text-[11px] text-[#76786b] tabular-nums">
                          {doneSlots}/{slots.length}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-semibold ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  {/* Time-slotted Checkboxes */}
                  <div className="mt-4 space-y-2">
                    {slots.map((slot) => {
                      const isBusy = togglingKey === slot.slot_key;
                      const showDetail = pillar === 'exercise' && Boolean(slot.detail);
                      return (
                        <button
                          key={slot.slot_key}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleSlot(slot)}
                          className={`w-full flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                            slot.is_checked
                              ? 'border-[#8a9a5b] bg-[#eef3df]/70'
                              : 'border-[#e4e2de] bg-[#fbf9f5] hover:bg-[#f5f3ef]'
                          }`}
                        >
                          <span className="shrink-0 text-[#56642b]">
                            {slot.is_checked ? (
                              <CheckSquare className="h-5 w-5 text-[#56642b]" />
                            ) : (
                              <Square className="h-5 w-5 text-[#76786b]" />
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="rounded-md bg-[#ffffff] px-2 py-0.5 font-mono-tabular text-xs font-bold text-[#56642b] shadow-2xs">
                                  {slot.scheduled_time}
                                </span>
                                <span
                                  className={`text-sm font-semibold ${
                                    slot.is_checked ? 'text-[#3e4c16]' : 'text-[#1b1c1a]'
                                  }`}
                                >
                                  {slot.label}
                                </span>
                              </div>

                              {slot.is_checked && (
                                <Check className="h-4 w-4 text-[#56642b]" />
                              )}
                            </div>

                            {showDetail && (
                              <p className="mt-1 text-xs text-[#46483c]">{slot.detail}</p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Card Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f5f3ef]">
                  <button
                    type="button"
                    onClick={onOpenSchedule}
                    className="text-xs font-semibold text-[#56642b] hover:underline cursor-pointer"
                  >
                    Ubah Jadwal
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openStoryModal(pillar)}
                      className="rounded-full bg-[#f5f3ef] px-3.5 py-1.5 text-[11px] font-semibold text-[#46483c] hover:bg-[#efeeea] cursor-pointer"
                    >
                      + Story
                    </button>
                    <button
                      type="button"
                      disabled={submittingChecklist || doneSlots === 0}
                      onClick={() => handleSubmitChecklist(pillar)}
                      className="rounded-full bg-[#56642b] px-4 py-1.5 text-[11px] font-semibold text-white hover:bg-[#3e4c16] disabled:opacity-45 cursor-pointer"
                    >
                      Ajukan {meta.label}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Compact Reminder Strip */}
        {schedule && schedule.stomach_tips.length > 0 && (
          <div className="rounded-[1.75rem] bg-[#f5f3ef] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#46483c]">
              <strong className="text-[#1b1c1a]">{schedule.stomach_tips_title}:</strong>{' '}
              {schedule.stomach_tips.join(' · ')}
            </p>
            <button
              type="button"
              onClick={onOpenPolaroid}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] px-4 py-1.5 text-xs font-semibold text-[#1b1c1a] shadow-xs hover:bg-[#efeeea] cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5 text-[#56642b]" />
              <span>Recap</span>
            </button>
          </div>
        )}
      </section>

      {/* Bottom Split (8 / 4): Riwayat & Mutasi Komitmen */}
      <section className="grid grid-cols-1 gap-7 lg:grid-cols-12 items-start">
        <div className="rounded-[2rem] bg-[#ffffff] p-6 sm:p-7 shadow-sm lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-[#1b1c1a]">
              Riwayat Verifikasi
            </h2>
            <span className="rounded-full bg-[#f5f3ef] px-3.5 py-1 text-xs font-semibold text-[#46483c] tabular-nums">
              {recentReports.length} catatan
            </span>
          </div>

          {recentReports.length === 0 ? (
            <div className="rounded-[1.5rem] bg-[#f5f3ef] p-8 text-center">
              <p className="text-sm font-semibold text-[#1b1c1a]">Belum ada riwayat</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {recentReports.slice(0, 6).map((r) => (
                <div
                  key={r.id}
                  className="flex items-start gap-3.5 rounded-[1.5rem] bg-[#fbf9f5] p-4 shadow-xs"
                >
                  {r.photo_url ? (
                    <img
                      src={r.photo_url}
                      alt={r.title}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 rounded-[1rem] object-cover shrink-0"
                    />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eef3df] text-[#56642b] shrink-0">
                      {r.status === 'verified' ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : (
                        <Clock className="h-5 w-5" />
                      )}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#56642b]">
                        {PILLAR_META[r.pillar].label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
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
                            ? 'Ditolak'
                            : 'Menunggu'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-semibold text-[#1b1c1a]">
                      {r.title}
                    </p>
                    {r.notes && r.notes !== r.title && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[#46483c]">
                        {r.notes}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-[#76786b] tabular-nums">
                      {r.report_date}
                      {r.verifier_username ? ` · @${r.verifier_username}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right 4 cols: Mutasi Komitmen */}
        <div className="rounded-[2rem] bg-[#f5f3ef] p-6 sm:p-7 shadow-sm lg:col-span-4">
          <h2 className="mb-4 font-display text-2xl font-semibold text-[#1b1c1a]">
            Mutasi Komitmen
          </h2>

          {transactions.length === 0 ? (
            <div className="rounded-[1.5rem] bg-[#ffffff] p-6 text-center text-xs text-[#76786b]">
              Belum ada mutasi.
            </div>
          ) : (
            <div className="space-y-3">
              {transactions.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-[1.25rem] bg-[#ffffff] p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        tx.tx_type === 'penalty'
                          ? 'bg-[#ffdada] text-[#380b10]'
                          : tx.tx_type === 'reward'
                            ? 'bg-[#d9eaa3] text-[#161f00]'
                            : 'bg-[#f5f3ef] text-[#46483c]'
                      }`}
                    >
                      {tx.tx_type === 'penalty'
                        ? 'Denda'
                        : tx.tx_type === 'reward'
                          ? 'Tabungan'
                          : tx.tx_type === 'consultation'
                            ? 'Konsultasi'
                            : 'Setoran'}
                    </span>
                    <span className="font-mono-tabular text-xs font-bold text-[#1b1c1a]">
                      {tx.tx_type === 'penalty' || tx.tx_type === 'consultation' ? '-' : '+'}
                      {formatRupiah(tx.amount)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#46483c]">{tx.description}</p>
                  <p className="mt-1 text-[11px] text-[#76786b] tabular-nums">
                    Streak {tx.streak_before} → {tx.streak_after} · Health{' '}
                    {tx.health_bar_delta >= 0
                      ? `+${tx.health_bar_delta}%`
                      : `${tx.health_bar_delta}%`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Instagram-Story Live Camera Modal */}
      {modalPillar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm">
          <div className="relative flex h-[min(660px,88vh)] w-full max-w-[390px] flex-col justify-between overflow-hidden rounded-[2rem] bg-[#141512] text-white shadow-2xl">
            {/* Full-Bleed Camera Viewfinder or Captured Photo */}
            {photoPreview ? (
              <img
                src={photoPreview}
                alt="Story"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`absolute inset-0 h-full w-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  } ${cameraState === 'live' ? 'opacity-100' : 'opacity-0'}`}
                />
                {cameraState !== 'live' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#1a1c17] px-6 text-center">
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-[#d9eaa3]">
                      <Camera className="h-7 w-7" />
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#d9eaa3] px-4 py-2 text-xs font-semibold text-[#161f00]">
                        <Camera className="h-3.5 w-3.5" />
                        <span>Buka Kamera</span>
                        <input
                          ref={nativeCameraInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => handleOptionalFile(e, setPhotoPreview)}
                          className="hidden"
                        />
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white">
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Galeri</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleOptionalFile(e, setPhotoPreview)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="text-[11px] font-medium text-white/70 underline cursor-pointer"
                    >
                      Aktifkan Kamera Live
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Hidden fallback input when shutter clicked without live stream */}
            {cameraState === 'live' && (
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleOptionalFile(e, setPhotoPreview)}
                className="hidden"
              />
            )}

            {/* Top & Bottom Scrims */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/65 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />

            {/* Top Overlay Controls */}
            <div className="relative z-10 flex items-center justify-between gap-2 p-4">
              {photoPreview ? (
                <button
                  type="button"
                  onClick={() => setPhotoPreview('')}
                  aria-label="Foto ulang"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={closeStoryModal}
                  aria-label="Tutup kamera"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              {/* Compact Pillar Switcher */}
              <div className="flex items-center gap-1 rounded-full bg-black/45 p-1 backdrop-blur-md">
                {(['exercise', 'diet', 'sleep', 'water'] as PillarType[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setModalPillar(p)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition-all cursor-pointer ${
                      modalPillar === p
                        ? 'bg-[#d9eaa3] text-[#161f00]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {p === 'exercise'
                      ? 'Olahraga'
                      : p === 'diet'
                        ? 'Makan'
                        : p === 'sleep'
                          ? 'Tidur'
                          : 'Air'}
                  </button>
                ))}
              </div>

              {photoPreview ? (
                <button
                  type="button"
                  onClick={closeStoryModal}
                  aria-label="Tutup"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                  }
                  aria-label="Balik kamera"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Bottom Controls */}
            {!photoPreview ? (
              <div className="relative z-10 flex items-center justify-between px-7 pb-7 pt-4">
                {/* Gallery Picker */}
                <label
                  title="Galeri"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/35 bg-black/40 text-white backdrop-blur-md hover:bg-black/60"
                >
                  <ImageIcon className="h-5 w-5" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleOptionalFile(e, setPhotoPreview)}
                    className="hidden"
                  />
                </label>

                {/* Instagram Shutter Button */}
                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  aria-label="Ambil foto"
                  className="flex h-18 w-18 items-center justify-center rounded-full border-4 border-white p-1 transition-transform active:scale-90 cursor-pointer"
                >
                  <span className="h-full w-full rounded-full bg-white" />
                </button>

                {/* Native Device Camera Shortcut */}
                <label
                  title="Kamera Perangkat"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/35 bg-black/40 text-white backdrop-blur-md hover:bg-black/60"
                >
                  <Camera className="h-5 w-5" />
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handleOptionalFile(e, setPhotoPreview)}
                    className="hidden"
                  />
                </label>
              </div>
            ) : (
              <form onSubmit={handleSubmitStory} className="relative z-10 space-y-3 p-4 pb-5">
                <input
                  type="text"
                  value={storyCaption}
                  onChange={(e) => setStoryCaption(e.target.value)}
                  placeholder="Tulis keterangan..."
                  className="w-full rounded-full bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/70 backdrop-blur-md border border-white/20 focus:border-[#d9eaa3] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-black/45 px-3 py-1.5 text-[11px] font-medium text-white/90 backdrop-blur-md">
                    @{user.username} · {PILLAR_META[modalPillar].label}
                  </span>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#d9eaa3] px-5 py-2.5 text-xs font-semibold text-[#161f00] shadow-lg hover:bg-[#c8de86] disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{submitting ? 'Mengirim...' : 'Kirim Story'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};


