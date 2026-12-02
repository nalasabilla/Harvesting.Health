import React, { useMemo, useState } from 'react';
import { ArrowRight, Leaf, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRupiah } from '../lib/assets';
import { PillarType, UserProfile } from '../types';

interface OnboardingQuestionnaireProps {
  user: UserProfile;
  onCompleted: (updatedUser: UserProfile) => void;
}

export const OnboardingQuestionnaire: React.FC<OnboardingQuestionnaireProps> = ({
  user,
  onCompleted,
}) => {
  const savedPref = (() => {
    try {
      const raw = localStorage.getItem('hh_onboarding_pref');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const [focusPillar, setFocusPillar] = useState<PillarType>(
    savedPref?.focusPillar || 'diet'
  );
  const [activityLevel, setActivityLevel] = useState<'ringan' | 'sedang' | 'aktif'>('sedang');
  const [weightKg, setWeightKg] = useState<number>(62);
  const [heightCm, setHeightCm] = useState<number>(168);
  const [currentSleep, setCurrentSleep] = useState<number>(
    savedPref?.currentSleep || 6.5
  );
  const [currentWater, setCurrentWater] = useState<number>(
    savedPref?.currentWater || 1.5
  );
  const initialPenalty =
    savedPref && savedPref.penaltyRate !== undefined
      ? Number(savedPref.penaltyRate)
      : 25000;
  const [penaltyRate, setPenaltyRate] = useState<number>(initialPenalty);
  const [commitmentDeposit, setCommitmentDeposit] = useState<number>(
    initialPenalty === 0 ? 0 : 250000
  );
  const [communityAlias, setCommunityAlias] = useState<string>(user.community_alias);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const recommendation = useMemo(() => {
    const exerciseMins =
      activityLevel === 'ringan' ? 25 : activityLevel === 'sedang' ? 35 : 45;
    const sleepHours = currentSleep < 7 ? 7.5 : 8.0;
    const weightWater =
      Math.round((weightKg * 0.033 + (activityLevel === 'aktif' ? 0.3 : 0)) * 10) / 10;
    const waterLiters = Math.max(
      1.8,
      Math.min(3.5, Math.max(weightWater, currentWater >= 2.0 ? 2.5 : 2.0))
    );
    return {
      dietMeals: 3,
      exerciseMins,
      sleepHours,
      waterLiters,
    };
  }, [activityLevel, weightKg, currentSleep, currentWater]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          focus_pillar: focusPillar,
          activity_level: activityLevel,
          weight_kg: weightKg,
          height_cm: heightCm,
          current_sleep_hours: currentSleep,
          current_water_liters: currentWater,
          penalty_rate: penaltyRate,
          commitment_deposit: commitmentDeposit,
          community_alias: communityAlias,
        }),
      });
      onCompleted(res.user);
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan kuesioner onboarding.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf9f5] px-4 py-10 sm:px-6 lg:px-12">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Soft Editorial Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[2rem] bg-[#f5f3ef] p-7 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#ffffff] px-3.5 py-1 text-xs font-semibold text-[#56642b] shadow-sm">
              <Leaf className="h-3.5 w-3.5" />
              <span>Onboarding · @{user.username}</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-semibold text-[#1b1c1a] sm:text-4xl">
              Target Harian Anda
            </h1>
          </div>
          <div className="rounded-full bg-[#d9eaa3] px-4 py-2 text-xs font-semibold text-[#161f00] tabular-nums shadow-sm">
            Health Bar: 100%
          </div>
        </div>

        {error && (
          <div className="rounded-[1.5rem] bg-[#ffdada] px-5 py-3.5 text-sm font-medium text-[#380b10]">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start"
        >
          {/* Left Form Questions */}
          <div className="space-y-6 rounded-[2rem] bg-[#ffffff] p-6 sm:p-8 shadow-sm lg:col-span-7">
            <div>
              <label className="mb-3 block text-xs font-semibold text-[#1b1c1a]">
                1. Pilar Fokus Utama Anda
              </label>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { id: 'diet' as PillarType, label: 'Pola Makan' },
                  { id: 'exercise' as PillarType, label: 'Olahraga' },
                  { id: 'sleep' as PillarType, label: 'Tidur' },
                  { id: 'water' as PillarType, label: 'Air Putih' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFocusPillar(opt.id)}
                    className={`rounded-full px-4 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      focusPillar === opt.id
                        ? 'bg-[#56642b] text-white shadow-sm'
                        : 'bg-[#f5f3ef] text-[#46483c] hover:bg-[#efeeea]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-3 block text-xs font-semibold text-[#1b1c1a]">
                2. Tingkat Aktivitas Fisik Saat Ini
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { id: 'ringan' as const, label: 'Ringan', desc: 'Banyak duduk' },
                  { id: 'sedang' as const, label: 'Sedang', desc: 'Jalan santai rutin' },
                  { id: 'aktif' as const, label: 'Aktif', desc: 'Olahraga 3-5x/pekan' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setActivityLevel(opt.id)}
                    className={`rounded-[1.5rem] p-3.5 text-left transition-all cursor-pointer ${
                      activityLevel === opt.id
                        ? 'bg-[#d9eaa3] text-[#161f00] shadow-sm'
                        : 'bg-[#f5f3ef] text-[#46483c] hover:bg-[#efeeea]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] opacity-80">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#46483c]">
                  Berat (kg)
                </label>
                <input
                  type="number"
                  min={30}
                  max={250}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="w-full rounded-full bg-[#f5f3ef] px-4 py-2.5 text-sm tabular-nums focus:bg-[#efeeea] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#46483c]">
                  Tinggi (cm)
                </label>
                <input
                  type="number"
                  min={100}
                  max={230}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                  className="w-full rounded-full bg-[#f5f3ef] px-4 py-2.5 text-sm tabular-nums focus:bg-[#efeeea] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#46483c]">
                  Tidur Kini (jam)
                </label>
                <input
                  type="number"
                  step={0.5}
                  min={3}
                  max={12}
                  value={currentSleep}
                  onChange={(e) => setCurrentSleep(Number(e.target.value))}
                  className="w-full rounded-full bg-[#f5f3ef] px-4 py-2.5 text-sm tabular-nums focus:bg-[#efeeea] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#46483c]">
                  Air Kini (L)
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0.5}
                  max={5}
                  value={currentWater}
                  onChange={(e) => setCurrentWater(Number(e.target.value))}
                  className="w-full rounded-full bg-[#f5f3ef] px-4 py-2.5 text-sm tabular-nums focus:bg-[#efeeea] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-3 block text-xs font-semibold text-[#1b1c1a]">
                3. Komitmen Denda Virtual per Pelanggaran Target
              </label>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { amount: 0, tier: 'Tanpa Denda' },
                  { amount: 10000, tier: 'Pemula' },
                  { amount: 25000, tier: 'Ideal' },
                  { amount: 50000, tier: 'Teguh' },
                ].map((opt) => (
                  <button
                    key={opt.amount}
                    type="button"
                    onClick={() => {
                      setPenaltyRate(opt.amount);
                      if (opt.amount === 0) {
                        setCommitmentDeposit(0);
                      } else if (commitmentDeposit === 0) {
                        setCommitmentDeposit(250000);
                      }
                    }}
                    className={`rounded-[1.5rem] p-3.5 text-center transition-all cursor-pointer ${
                      penaltyRate === opt.amount
                        ? 'bg-[#8b4c50] text-white shadow-md'
                        : 'bg-[#f5f3ef] text-[#1b1c1a] hover:bg-[#ffdada]/50'
                    }`}
                  >
                    <div className="text-[11px] opacity-80">{opt.tier}</div>
                    <div className="mt-0.5 font-display text-sm font-semibold tabular-nums">
                      {formatRupiah(opt.amount)}
                    </div>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[#76786b]">
                Rp 0 = tanpa denda & tanpa tabungan.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#46483c]">
                  Saldo Komitmen Awal (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={25000}
                  value={commitmentDeposit}
                  onChange={(e) => setCommitmentDeposit(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-full bg-[#f5f3ef] px-4 py-2.5 text-sm tabular-nums focus:bg-[#efeeea] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#46483c]">
                  Alias Semi-Anonim Komunitas
                </label>
                <input
                  type="text"
                  value={communityAlias}
                  onChange={(e) => setCommunityAlias(e.target.value)}
                  className="w-full rounded-full bg-[#f5f3ef] px-4 py-2.5 text-sm focus:bg-[#efeeea] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Right Live Calculated Recommendation Summary */}
          <div className="space-y-6 rounded-[2rem] bg-[#f5f3ef] p-6 sm:p-8 shadow-sm lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#56642b]">
                <Sparkles className="h-4 w-4" />
                <span>Target Otomatis</span>
              </div>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#1b1c1a]">
                Rekomendasi Harian
              </h2>
            </div>

            <div className="space-y-2.5">
              {[
                { label: 'Pola Makan', val: `${recommendation.dietMeals} porsi / hari` },
                { label: 'Olahraga', val: `${recommendation.exerciseMins} menit / hari` },
                { label: 'Tidur', val: `${recommendation.sleepHours} jam / malam` },
                { label: 'Air Putih', val: `${recommendation.waterLiters} L / hari` },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-[1.25rem] bg-[#ffffff] px-4 py-3 text-sm shadow-xs"
                >
                  <span className="text-[#46483c]">{row.label}</span>
                  <span className="font-semibold text-[#1b1c1a] tabular-nums">{row.val}</span>
                </div>
              ))}
              <div className="flex items-center justify-between rounded-[1.25rem] bg-[#ffdada]/70 px-4 py-3 text-sm">
                <span className="text-[#380b10]">Denda Pelanggaran</span>
                <span className="font-semibold text-[#8b4c50] tabular-nums">
                  {penaltyRate === 0 ? 'Rp 0 (Tanpa Denda)' : formatRupiah(penaltyRate)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#56642b] px-6 py-3.5 text-sm font-semibold text-white shadow-md hover:bg-[#3e4c16] disabled:opacity-60 transition-all cursor-pointer"
            >
              <span>
                {saving ? 'Menyimpan Target...' : 'Aktifkan Target & Masuk Beranda'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
