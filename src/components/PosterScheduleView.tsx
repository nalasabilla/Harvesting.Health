import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  Check,
  CheckSquare,
  Download,
  Droplets,
  Edit3,
  Flame,
  Leaf,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { exportScheduleToPDF } from '../lib/exports';
import {
  MealSlot,
  StretchItem,
  UserProfile,
  UserSchedule,
  WaterSlot,
} from '../types';

interface PosterScheduleViewProps {
  user: UserProfile;
  initialSchedule?: UserSchedule | null;
  onScheduleSaved?: (schedule: UserSchedule) => Promise<void> | void;
  onOpenChecklist?: () => void;
  targetUserId?: number;
  targetUsername?: string;
  officerMode?: boolean;
  lockedByUser?: boolean;
}

export const PosterScheduleView: React.FC<PosterScheduleViewProps> = ({
  user,
  initialSchedule,
  onScheduleSaved,
  onOpenChecklist,
  targetUserId,
  targetUsername,
  officerMode = false,
  lockedByUser = false,
}) => {
  const [schedule, setSchedule] = useState<UserSchedule | null>(initialSchedule || null);
  const [draft, setDraft] = useState<UserSchedule | null>(initialSchedule || null);
  const [loading, setLoading] = useState(!initialSchedule);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const q = targetUserId ? `?user_id=${targetUserId}` : '';
        const res = await apiRequest<{ schedule: UserSchedule }>(`/api/schedule${q}`);
        if (active) {
          setSchedule(res.schedule);
          setDraft(res.schedule);
        }
      } catch (err: any) {
        if (active) setFeedback(err.message || 'Gagal memuat jadwal.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [targetUserId]);

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    setFeedback('');
    try {
      const payload =
        officerMode && targetUserId ? { ...draft, target_user_id: targetUserId } : draft;
      const res = await apiRequest<{ schedule: UserSchedule }>('/api/schedule', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSchedule(res.schedule);
      setDraft(res.schedule);
      setEditing(false);
      setFeedback(
        officerMode
          ? `Jadwal awal @${targetUsername || 'pengguna'} tersimpan.`
          : 'Jadwal tersimpan.'
      );
      if (onScheduleSaved) {
        await onScheduleSaved(res.schedule);
      }
    } catch (err: any) {
      setFeedback(err.message || 'Gagal menyimpan jadwal.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetTemplate = () => {
    if (!draft) return;
    setDraft({
      ...draft,
      header_tag: 'HARVESTING.HEALTH · JADWAL PRIBADI',
      title: 'Rutinitas Sehat 4 Pilar',
      subtitle: 'Pola Makan · Olahraga · Hidrasi · Tidur',
      motto: 'Konsisten setiap hari.',
      meal_slots: [
        { id: 'meal_1', time: '07.30', title: 'Sarapan', detail: '' },
        { id: 'meal_2', time: '10.30', title: 'Camilan Buah', detail: '' },
        { id: 'meal_3', time: '15.30', title: 'Camilan Sore', detail: '' },
        { id: 'meal_4', time: '18.30', title: 'Makan Malam', detail: '' },
      ],
      water_slots: [
        { id: 'w_1', time: '07.00', label: 'Minum Pagi', amountMl: 300 },
        { id: 'w_2', time: '10.00', label: 'Minum Siang Awal', amountMl: 400 },
        { id: 'w_3', time: '13.00', label: 'Minum Siang', amountMl: 400 },
        { id: 'w_4', time: '16.00', label: 'Minum Sore', amountMl: 450 },
        { id: 'w_5', time: '20.00', label: 'Minum Malam', amountMl: 450 },
      ],
      sleep_slot: {
        time: '22.00',
        label: 'Tidur malam tepat waktu',
        detail: '',
      },
    });
  };

  const addMealSlot = () => {
    if (!draft) return;
    const newSlot: MealSlot = {
      id: `meal_${Date.now()}`,
      time: '12.30',
      title: 'Makan Siang',
      detail: '',
    };
    setDraft({ ...draft, meal_slots: [...draft.meal_slots, newSlot] });
  };

  const addWaterSlot = () => {
    if (!draft) return;
    const newWater: WaterSlot = {
      id: `w_${Date.now()}`,
      time: '14.30',
      label: 'Minum Air',
      amountMl: 300,
    };
    setDraft({ ...draft, water_slots: [...draft.water_slots, newWater] });
  };

  const addStretch = () => {
    if (!draft) return;
    const next: StretchItem = {
      id: `st_${Date.now()}`,
      title: 'Bahu',
      detail: 'Putar 10x',
    };
    setDraft({ ...draft, stretches: [...draft.stretches, next] });
  };

  if (loading || !schedule || !draft) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-10">
        <div className="h-96 rounded-[2rem] bg-[#f5f3ef] animate-pulse" />
      </div>
    );
  }

  const activeData = editing ? draft : schedule;

  return (
    <div className={officerMode ? 'space-y-4' : 'mx-auto max-w-5xl px-4 py-6 sm:px-8 space-y-5'}>
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] bg-[#ffffff] px-5 py-3.5 shadow-sm border border-[#e4e2de]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#eef3df] text-[#56642b]">
            <Leaf className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#1b1c1a]">
              {officerMode
                ? `Jadwal Awal · @${targetUsername || 'pengguna'}`
                : 'Template Jadwal Rutinitas'}
            </p>
            {lockedByUser && (
              <p className="text-[11px] text-[#8b4c50]">Dikelola mandiri oleh pengguna</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenChecklist && !editing && (
            <button
              type="button"
              onClick={onOpenChecklist}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#d9eaa3] px-4 py-2 text-xs font-semibold text-[#161f00] hover:bg-[#c8de86] transition-colors cursor-pointer"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Checklist</span>
            </button>
          )}

          {!lockedByUser && !editing && (
            <button
              type="button"
              onClick={() => {
                setDraft(schedule);
                setEditing(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f3ef] px-4 py-2 text-xs font-semibold text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#56642b]" />
              <span>Edit</span>
            </button>
          )}

          {editing && (
            <>
              <button
                type="button"
                onClick={handleResetTemplate}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f3ef] px-3.5 py-2 text-xs font-semibold text-[#46483c] hover:bg-[#efeeea] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(schedule);
                  setEditing(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#ffdada] px-4 py-2 text-xs font-semibold text-[#380b10] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Batal</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#56642b] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#3e4c16] disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </>
          )}

          {!editing && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1b1c1a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#33352f] transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak</span>
              </button>
              <button
                type="button"
                onClick={() => exportScheduleToPDF(user, schedule)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#56642b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3e4c16] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PDF</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div className="no-print flex items-center justify-between gap-4 rounded-[1.25rem] bg-[#d9eaa3]/70 px-5 py-3 text-xs font-semibold text-[#161f00]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="rounded-full bg-white/80 px-3 py-1 text-[11px] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Original Harvesting.Health Botanical Autumn Printable Sheet */}
      <article className="mx-auto overflow-hidden rounded-[2rem] border border-[#e4e2de] bg-[#fbf9f5] p-5 sm:p-8 text-[#1b1c1a] shadow-lg print:shadow-none print:border-0 print:p-4 space-y-5">
        {/* Botanical Olive Banner Header */}
        <header className="rounded-[1.5rem] bg-[#56642b] px-6 py-5 text-white">
          {editing ? (
            <div className="space-y-2">
              <input
                type="text"
                value={draft.header_tag}
                onChange={(e) => setDraft({ ...draft, header_tag: e.target.value })}
                className="w-full rounded-lg bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#d9eaa3]"
              />
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full rounded-lg bg-white/15 px-3 py-1.5 font-display text-2xl font-bold text-white"
              />
              <input
                type="text"
                value={draft.subtitle}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                className="w-full rounded-lg bg-white/15 px-3 py-1 text-xs text-white/90"
              />
            </div>
          ) : (
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#d9eaa3]">
                  {activeData.header_tag}
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                  {activeData.title}
                </h1>
                <p className="mt-1 text-xs text-white/85">{activeData.subtitle}</p>
              </div>
              <span className="rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-[#d9eaa3]">
                @{targetUsername || user.username}
              </span>
            </div>
          )}
        </header>

        {/* Row 1: Pola Makan & Minum Air (Clean Time-Slot Cards) */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Pola Makan */}
          <div className="rounded-[1.5rem] border border-[#e4e2de] bg-[#ffffff] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#d9eaa3] text-[#161f00]">
                  <Utensils className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                  Jadwal Makan
                </h2>
              </div>
              {editing && (
                <button
                  type="button"
                  onClick={addMealSlot}
                  className="inline-flex items-center gap-1 rounded-full bg-[#eef3df] px-2.5 py-1 text-[11px] font-semibold text-[#3e4c16] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Jam
                </button>
              )}
            </div>

            <div className="space-y-2">
              {activeData.meal_slots.map((meal, idx) => (
                <div
                  key={meal.id}
                  className="flex items-center gap-2.5 rounded-xl bg-[#f5f3ef] px-3.5 py-2.5 text-xs"
                >
                  {editing ? (
                    <>
                      <input
                        type="text"
                        value={meal.time}
                        onChange={(e) => {
                          const next = [...draft.meal_slots];
                          next[idx] = { ...next[idx], time: e.target.value };
                          setDraft({ ...draft, meal_slots: next });
                        }}
                        className="w-16 rounded border border-[#c6c8b8] bg-white px-2 py-1 font-mono-tabular font-bold"
                      />
                      <input
                        type="text"
                        value={meal.title}
                        onChange={(e) => {
                          const next = [...draft.meal_slots];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setDraft({ ...draft, meal_slots: next });
                        }}
                        className="flex-1 rounded border border-[#c6c8b8] bg-white px-2 py-1 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            meal_slots: draft.meal_slots.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#8b4c50] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="rounded-md bg-[#ffffff] px-2 py-0.5 font-mono-tabular font-bold text-[#56642b]">
                        {meal.time}
                      </span>
                      <span className="font-semibold text-[#1b1c1a]">{meal.title}</span>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Minum Air */}
          <div className="rounded-[1.5rem] border border-[#e4e2de] bg-[#ffffff] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#eef3df] text-[#56642b]">
                  <Droplets className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                  Jadwal Minum Air
                </h2>
              </div>
              {editing && (
                <button
                  type="button"
                  onClick={addWaterSlot}
                  className="inline-flex items-center gap-1 rounded-full bg-[#eef3df] px-2.5 py-1 text-[11px] font-semibold text-[#3e4c16] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Jam
                </button>
              )}
            </div>

            <div className="space-y-2">
              {activeData.water_slots.map((w, idx) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#f5f3ef] px-3.5 py-2.5 text-xs"
                >
                  {editing ? (
                    <>
                      <input
                        type="text"
                        value={w.time}
                        onChange={(e) => {
                          const next = [...draft.water_slots];
                          next[idx] = { ...next[idx], time: e.target.value };
                          setDraft({ ...draft, water_slots: next });
                        }}
                        className="w-16 rounded border border-[#c6c8b8] bg-white px-2 py-1 font-mono-tabular font-bold"
                      />
                      <input
                        type="number"
                        step="50"
                        value={w.amountMl}
                        onChange={(e) => {
                          const next = [...draft.water_slots];
                          next[idx] = { ...next[idx], amountMl: Number(e.target.value) };
                          setDraft({ ...draft, water_slots: next });
                        }}
                        className="w-24 rounded border border-[#c6c8b8] bg-white px-2 py-1 font-mono-tabular"
                      />
                      <span className="text-[#76786b]">ml</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            water_slots: draft.water_slots.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#8b4c50] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="rounded-md bg-[#ffffff] px-2 py-0.5 font-mono-tabular font-bold text-[#56642b]">
                        {w.time}
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#1b1c1a]">
                        {w.amountMl} ml
                      </span>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Row 2: Jadwal Olahraga Mingguan + Gerakan Dasar (Autumn Stone Surface) */}
        <section className="rounded-[1.5rem] bg-[#f5f3ef] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#fef3c7] text-[#b45309]">
                <Flame className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                Jadwal Olahraga Mingguan
              </h2>
            </div>
            {editing ? (
              <input
                type="text"
                value={draft.weekly_plan.warmupNote}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    weekly_plan: { ...draft.weekly_plan, warmupNote: e.target.value },
                  })
                }
                className="rounded-full border border-[#c6c8b8] bg-white px-3 py-1 text-xs font-semibold text-[#b45309]"
              />
            ) : (
              <span className="rounded-full bg-[#fef3c7] px-3 py-1 text-[11px] font-semibold text-[#78350f]">
                {activeData.weekly_plan.warmupNote}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {activeData.weekly_plan.days.map((d, idx) => (
              <div
                key={d.day}
                className="rounded-2xl bg-[#ffffff] p-3 shadow-2xs border border-[#e4e2de]/70"
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#56642b]">
                  {d.day}
                </p>
                {editing ? (
                  <input
                    type="text"
                    value={d.activity}
                    onChange={(e) => {
                      const nextDays = [...draft.weekly_plan.days];
                      nextDays[idx] = { ...nextDays[idx], activity: e.target.value };
                      setDraft({
                        ...draft,
                        weekly_plan: { ...draft.weekly_plan, days: nextDays },
                      });
                    }}
                    className="mt-1 w-full rounded border border-[#c6c8b8] px-2 py-1 text-[11px]"
                  />
                ) : (
                  <p className="mt-1 text-xs font-medium text-[#1b1c1a] leading-snug">
                    {d.activity}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* 4 Gerakan Dasar (Autumn Cards) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {activeData.exercises.map((ex, idx) => (
              <div
                key={ex.id}
                className="rounded-2xl bg-[#ffffff] p-4 border border-[#e4e2de]/70"
              >
                {editing ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={ex.name}
                      onChange={(e) => {
                        const next = [...draft.exercises];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setDraft({ ...draft, exercises: next });
                      }}
                      className="w-full rounded border border-[#c6c8b8] px-2 py-1 text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={ex.reps}
                      onChange={(e) => {
                        const next = [...draft.exercises];
                        next[idx] = { ...next[idx], reps: e.target.value };
                        setDraft({ ...draft, exercises: next });
                      }}
                      className="w-full rounded border border-[#c6c8b8] px-2 py-1 text-[11px] font-semibold text-[#b45309]"
                    />
                    <input
                      type="text"
                      value={ex.description}
                      onChange={(e) => {
                        const next = [...draft.exercises];
                        next[idx] = { ...next[idx], description: e.target.value };
                        setDraft({ ...draft, exercises: next });
                      }}
                      className="w-full rounded border border-[#c6c8b8] px-2 py-1 text-[11px]"
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#1b1c1a]">{ex.name}</h3>
                      <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[10px] font-bold text-[#b45309]">
                        {ex.reps}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#46483c]">
                      {ex.description}
                    </p>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Row 3: Tidur + Peregangan & Pengingat Utama */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Tidur & Peregangan */}
          <div className="rounded-[1.5rem] border border-[#e4e2de] bg-[#ffffff] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ffd7ef] text-[#8a4778]">
                  <BedDouble className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-xl font-semibold text-[#1b1c1a]">
                  Tidur & Peregangan
                </h2>
              </div>
              {editing && (
                <button
                  type="button"
                  onClick={addStretch}
                  className="inline-flex items-center gap-1 rounded-full bg-[#eef3df] px-2.5 py-1 text-[11px] font-semibold text-[#3e4c16] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Peregangan
                </button>
              )}
            </div>

            {/* Sleep slot */}
            <div className="flex items-center gap-2.5 rounded-xl bg-[#f6e6f1]/70 px-3.5 py-2.5 text-xs">
              {editing ? (
                <>
                  <input
                    type="text"
                    value={draft.sleep_slot.time}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        sleep_slot: { ...draft.sleep_slot, time: e.target.value },
                      })
                    }
                    className="w-16 rounded border border-[#c6c8b8] bg-white px-2 py-1 font-mono-tabular font-bold"
                  />
                  <input
                    type="text"
                    value={draft.sleep_slot.label}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        sleep_slot: { ...draft.sleep_slot, label: e.target.value },
                      })
                    }
                    className="flex-1 rounded border border-[#c6c8b8] bg-white px-2 py-1 font-semibold"
                  />
                </>
              ) : (
                <>
                  <span className="rounded-md bg-white px-2 py-0.5 font-mono-tabular font-bold text-[#8a4778]">
                    {activeData.sleep_slot.time}
                  </span>
                  <span className="font-semibold text-[#1b1c1a]">
                    {activeData.sleep_slot.label}
                  </span>
                </>
              )}
            </div>

            {/* Stretches */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {activeData.stretches.map((st, idx) => (
                <div
                  key={st.id}
                  className="rounded-xl bg-[#f5f3ef] px-3 py-2 text-xs"
                >
                  {editing ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={st.title}
                          onChange={(e) => {
                            const next = [...draft.stretches];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setDraft({ ...draft, stretches: next });
                          }}
                          className="flex-1 rounded border border-[#c6c8b8] bg-white px-2 py-0.5 font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              stretches: draft.stretches.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-[#8b4c50] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={st.detail}
                        onChange={(e) => {
                          const next = [...draft.stretches];
                          next[idx] = { ...next[idx], detail: e.target.value };
                          setDraft({ ...draft, stretches: next });
                        }}
                        className="w-full rounded border border-[#c6c8b8] bg-white px-2 py-0.5"
                      />
                    </div>
                  ) : (
                    <p className="text-[#1b1c1a]">
                      <strong className="text-[#56642b]">{st.title}:</strong> {st.detail}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Pengingat Utama (Autumn Warm Box) */}
          <div className="rounded-[1.5rem] bg-[#fef3c7]/65 border border-[#f59e0b]/25 p-5 space-y-3">
            {editing ? (
              <div className="space-y-2">
                <input
                  type="text"
                  value={draft.stomach_tips_title}
                  onChange={(e) =>
                    setDraft({ ...draft, stomach_tips_title: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#c6c8b8] bg-white px-3 py-1 font-display text-lg font-semibold"
                />
                {draft.stomach_tips.map((tip, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tip}
                      onChange={(e) => {
                        const next = [...draft.stomach_tips];
                        next[idx] = e.target.value;
                        setDraft({ ...draft, stomach_tips: next });
                      }}
                      className="flex-1 rounded border border-[#c6c8b8] bg-white px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          stomach_tips: draft.stomach_tips.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-[#8b4c50] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      stomach_tips: [...draft.stomach_tips, 'Catatan baru'],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#78350f] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Tambah
                </button>
              </div>
            ) : (
              <>
                <h2 className="font-display text-xl font-semibold text-[#78350f]">
                  {activeData.stomach_tips_title}
                </h2>
                <ul className="space-y-2 text-xs text-[#1b1c1a]">
                  {activeData.stomach_tips.map((tip, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#b45309]" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <footer className="pt-1 text-center">
          {editing ? (
            <input
              type="text"
              value={draft.motto}
              onChange={(e) => setDraft({ ...draft, motto: e.target.value })}
              className="w-full max-w-sm rounded-lg border border-[#c6c8b8] bg-white px-3 py-1 text-center font-display text-sm italic text-[#56642b]"
            />
          ) : (
            <p className="font-display text-sm italic text-[#56642b]">
              {activeData.motto}
            </p>
          )}
        </footer>
      </article>
    </div>
  );
};
