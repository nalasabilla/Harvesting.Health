import React, { useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  CheckCircle2,
  Droplets,
  Flame,
  Leaf,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sprout,
  Stethoscope,
  User,
  Utensils,
} from 'lucide-react';
import { apiRequest, setStoredToken } from '../lib/api';
import { AUTUMN_ASSETS, formatRupiah } from '../lib/assets';
import { PillarType, UserProfile, UserRole } from '../types';

interface WelcomeAuthViewProps {
  onAuthenticated: (user: UserProfile) => void;
}

const BASE = import.meta.env.BASE_URL || '/';
const SLIDE_1_URL = `${BASE}assets/aistudio/Pink_and_Green_Illustration_Florist_Presentation__1__04b5fc00.jpg`;
const SLIDE_2_URL = `${BASE}assets/aistudio/Pink_and_Green_Illustration_Florist_Presentation__2__5f0c9f33.jpg`;
const BOTANICAL_BG_URL = AUTUMN_ASSETS.heroWelcome;

export const WelcomeAuthView: React.FC<WelcomeAuthViewProps> = ({
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'welcome' | 'login' | 'register'>('welcome');
  const [slide1Error, setSlide1Error] = useState(false);
  const [slide2Error, setSlide2Error] = useState(false);
  const [bgError, setBgError] = useState(false);

  // Auth fields
  const [role, setRole] = useState<UserRole>('member');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Quick onboarding preferences matching Daftar_Akun___Onboarding_Web.html
  const [focusPillar, setFocusPillar] = useState<PillarType>('diet');
  const [targetWater, setTargetWater] = useState<number>(2.0);
  const [targetSleep, setTargetSleep] = useState<number>(8);
  const [penaltyRate, setPenaltyRate] = useState<number>(25000);

  const handleCheckUsername = async (val: string) => {
    const cleaned = val.trim().toLowerCase().replace(/^@+/, '');
    setUsername(cleaned);
    if (cleaned.length < 3) {
      setUsernameAvailable(null);
      return;
    }
    try {
      const res = await apiRequest<{ available: boolean }>(
        `/api/auth/check-username?username=${encodeURIComponent(cleaned)}`
      );
      setUsernameAvailable(res.available);
    } catch {
      setUsernameAvailable(null);
    }
  };

  const handleSubmitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            username,
            email,
            password,
            role,
            specialization: role === 'ahli_gizi' ? specialization : undefined,
          }),
        }
      );

      if (role === 'member') {
        try {
          localStorage.setItem(
            'hh_onboarding_pref',
            JSON.stringify({
              focusPillar,
              currentWater: targetWater,
              currentSleep: targetSleep,
              penaltyRate,
            })
          );
        } catch {
          // ignore storage errors
        }
      }

      setStoredToken(data.token);
      onAuthenticated(data.user);
    } catch (err: any) {
      setError(err.message || 'Gagal mendaftar.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        }
      );
      setStoredToken(data.token);
      onAuthenticated(data.user);
    } catch (err: any) {
      setError(err.message || 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  // SCREEN 1: Harvesting.Health - Selamat Datang
  if (mode === 'welcome') {
    return (
      <div className="min-h-screen bg-[#fbf9f5] text-[#1b1c1a] antialiased flex items-center justify-center">
        <main className="w-full">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-8 px-4 py-6">
            <div className="flex w-full flex-col items-center overflow-hidden rounded-xl border border-[#c6c8b8]/30 bg-[#fbf9f5] shadow-xl">
              {!slide1Error ? (
                <img
                  src={SLIDE_1_URL}
                  alt="Harvesting Health Presentation Slide 1"
                  referrerPolicy="no-referrer"
                  onError={() => setSlide1Error(true)}
                  className="block h-auto w-full select-none object-contain"
                />
              ) : (
                <div className="relative w-full overflow-hidden bg-[#f5f3ef]">
                  <img
                    src={AUTUMN_ASSETS.heroWelcome}
                    alt="Harvesting Health Musim Gugur"
                    referrerPolicy="no-referrer"
                    className="h-80 w-full object-cover sm:h-[420px]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1b1c1a]/75 via-[#1b1c1a]/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-8 text-white sm:p-12">
                    <p className="text-xs font-semibold tracking-wider text-[#d9eaa3]">
                      Harvesting.Health
                    </p>
                    <h1 className="mt-2 font-display text-3xl font-semibold sm:text-5xl">
                      Healthy Lifestyle Tracker & Komitmen Finansial Mandiri
                    </h1>
                  </div>
                </div>
              )}

              {!slide2Error && (
                <img
                  src={SLIDE_2_URL}
                  alt="Harvesting Health Presentation Slide 2"
                  referrerPolicy="no-referrer"
                  onError={() => setSlide2Error(true)}
                  className="block h-auto w-full select-none object-contain"
                />
              )}
            </div>

            <div className="flex flex-row items-center justify-center gap-4 py-2">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('login');
                }}
                className="cursor-pointer bg-[#4b5926] px-9 py-3 font-display text-xl font-medium tracking-wide text-white shadow-md transition-all duration-200 hover:bg-[#344018] hover:shadow-lg active:scale-95"
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('register');
                }}
                className="cursor-pointer bg-[#c95b87] px-8 py-3 font-display text-xl font-medium tracking-wide text-white shadow-md transition-all duration-200 hover:bg-[#ab4670] hover:shadow-lg active:scale-95"
              >
                Daftar Akun
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // SCREEN 2: Daftar Akun / Login (Botanical Split Layout)
  return (
    <div className="min-h-screen bg-[#fbf9f5] text-[#1b1c1a] antialiased flex flex-col items-center justify-center px-4 py-4">
      <main className="w-full max-w-7xl mx-auto">
        <div className="relative my-4 w-full overflow-hidden rounded-3xl shadow-xl">
          {/* Full Botanical Background */}
          <img
            src={bgError ? AUTUMN_ASSETS.heroWelcome : BOTANICAL_BG_URL}
            alt="Latar taman botanikal Harvesting.Health"
            referrerPolicy="no-referrer"
            onError={() => setBgError(true)}
            className="absolute inset-0 z-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 z-0 bg-gradient-to-r from-[#1b1c1a]/40 via-[#1b1c1a]/20 to-[#1b1c1a]/35 backdrop-blur-[0.5px]" />

          <div className="relative z-10 flex min-h-[780px] w-full flex-col items-stretch justify-between gap-8 p-6 lg:flex-row lg:gap-12 lg:p-10">
            {/* Left Editorial Botanical Column */}
            <div className="flex w-full flex-col justify-between py-2 select-none lg:w-5/12">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMode('welcome')}
                  className="flex cursor-pointer items-center gap-2 rounded-full bg-[#fbf9f5]/95 px-4 py-2 shadow-sm transition hover:bg-white"
                >
                  <Leaf className="h-4 w-4 text-[#56642b]" />
                  <span className="font-display text-base font-semibold tracking-wide text-[#56642b]">
                    Harvesting.Health
                  </span>
                </button>
                <span className="rounded-full bg-[#56642b]/90 px-3.5 py-1.5 text-[11px] font-medium tracking-wider text-[#fbf9f5]">
                  Jurnal Kebugaran Alami
                </span>
              </div>

              <div className="my-8 flex flex-col items-start lg:my-0">
                <div className="relative inline-block transition-transform duration-300 hover:scale-[1.02]">
                  <div className="-rotate-2 transform rounded-2xl bg-[#fbf9f5] px-8 py-4 text-[#8b4c50] shadow-lg">
                    <span className="block font-display text-4xl leading-none italic tracking-tight lg:text-5xl">
                      {mode === 'register' ? 'Create' : 'Welcome'}
                    </span>
                  </div>
                  <div className="-mt-3 ml-6 flex rotate-1 transform items-center gap-2 rounded-xl bg-[#8a9a5b] px-7 py-2.5 shadow-md">
                    <span className="font-display text-2xl tracking-wide text-white lg:text-3xl">
                      {mode === 'register' ? 'Your Account' : 'Back Again'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="hidden items-center gap-3 text-xs font-medium text-[#fbf9f5]/95 lg:flex">
                <Sprout className="h-4 w-4 text-[#d9eaa3]" />
                <span className="drop-shadow">Harvesting.Health</span>
              </div>
            </div>

            {/* Right Blush-Rose Auth Card */}
            <div className="flex w-full items-center justify-center lg:w-7/12">
              <div className="relative w-full rounded-2xl bg-[#f8afb6] p-7 text-[#1b1c1a] shadow-2xl sm:p-9 lg:p-10">
                <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1b1c1a] lg:text-3xl">
                      {mode === 'register' ? 'Buat Akun' : 'Masuk ke Akun'}
                    </h1>
                  </div>

                  {/* Mode Switcher */}
                  <div className="flex shrink-0 rounded-full bg-[#fbf9f5]/70 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setMode('login');
                      }}
                      className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                        mode === 'login'
                          ? 'bg-[#56642b] text-white shadow-sm'
                          : 'text-[#1b1c1a] hover:bg-[#fbf9f5]'
                      }`}
                    >
                      Masuk
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setMode('register');
                      }}
                      className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                        mode === 'register'
                          ? 'bg-[#56642b] text-white shadow-sm'
                          : 'text-[#1b1c1a] hover:bg-[#fbf9f5]'
                      }`}
                    >
                      Daftar Akun
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="mb-4 rounded-2xl border border-[#8b4c50]/40 bg-[#fbf9f5]/95 px-4 py-3 text-xs font-medium text-[#8b4c50]">
                    {error}
                  </div>
                )}

                {mode === 'register' ? (
                  <form onSubmit={handleSubmitRegister} className="space-y-4">
                    {/* Role Selector */}
                    <div>
                      <label className="mb-1.5 ml-1 block text-xs font-semibold text-[#1b1c1a]">
                        Peran Akun
                      </label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {[
                          { id: 'member' as UserRole, label: 'Pengguna', icon: Leaf },
                          { id: 'petugas' as UserRole, label: 'Petugas Verifikasi', icon: ShieldCheck },
                          { id: 'ahli_gizi' as UserRole, label: 'Ahli Gizi', icon: Stethoscope },
                        ].map((item) => {
                          const Icon = item.icon;
                          const active = role === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setRole(item.id)}
                              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold shadow-sm transition ${
                                active
                                  ? 'bg-[#56642b] text-white'
                                  : 'bg-[#fbf9f5]/85 text-[#1b1c1a] hover:bg-[#fbf9f5]'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3-Column Identity Fields matching design */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                          Username Unik
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#46483c]">
                            <User className="h-4 w-4" />
                          </span>
                          <input
                            type="text"
                            required
                            value={username}
                            onChange={(e) => handleCheckUsername(e.target.value)}
                            placeholder="username_anda"
                            className="w-full rounded-full bg-[#fbf9f5]/90 py-2.5 pr-3 pl-9 text-sm text-[#1b1c1a] placeholder-[#76786b] shadow-sm transition focus:bg-[#fbf9f5] focus:outline-none"
                          />
                        </div>
                        {usernameAvailable !== null && (
                          <p
                            className={`ml-2 text-[11px] font-semibold ${
                              usernameAvailable ? 'text-[#3e4c16]' : 'text-[#93000a]'
                            }`}
                          >
                            {usernameAvailable ? (
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Tersedia
                              </span>
                            ) : (
                              'Sudah digunakan'
                            )}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                          Email Aktif
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#46483c]">
                            <Mail className="h-4 w-4" />
                          </span>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="email@domain.com"
                            className="w-full rounded-full bg-[#fbf9f5]/90 py-2.5 pr-3 pl-9 text-sm text-[#1b1c1a] placeholder-[#76786b] shadow-sm transition focus:bg-[#fbf9f5] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                          Kata Sandi
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#46483c]">
                            <Lock className="h-4 w-4" />
                          </span>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Min. 6 karakter"
                            className="w-full rounded-full bg-[#fbf9f5]/90 py-2.5 pr-3 pl-9 text-sm text-[#1b1c1a] placeholder-[#76786b] shadow-sm transition focus:bg-[#fbf9f5] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {role === 'ahli_gizi' && (
                      <div className="space-y-1">
                        <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                          Bidang Spesialisasi Nutrisi
                        </label>
                        <input
                          type="text"
                          value={specialization}
                          onChange={(e) => setSpecialization(e.target.value)}
                          placeholder="Contoh: Nutrisi Klinis & Manajemen Metabolisme"
                          className="w-full rounded-full bg-[#fbf9f5]/90 px-4 py-2.5 text-sm text-[#1b1c1a] placeholder-[#76786b] shadow-sm focus:bg-[#fbf9f5] focus:outline-none"
                        />
                      </div>
                    )}

                    {/* Quick Preferences matching Daftar_Akun___Onboarding_Web.html */}
                    {role === 'member' && (
                      <>
                        <div className="space-y-2 pt-1">
                          <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                            Fokus Utama Hari Ini
                          </label>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {[
                              { id: 'diet' as PillarType, label: 'Pola Makan', icon: Utensils },
                              { id: 'exercise' as PillarType, label: 'Olahraga', icon: Flame },
                              { id: 'sleep' as PillarType, label: 'Tidur Nyenyak', icon: BedDouble },
                              { id: 'water' as PillarType, label: 'Hidrasi', icon: Droplets },
                            ].map((p) => {
                              const Icon = p.icon;
                              const active = focusPillar === p.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => setFocusPillar(p.id)}
                                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold shadow-sm transition ${
                                    active
                                      ? 'bg-[#56642b] text-[#fbf9f5]'
                                      : 'bg-[#fbf9f5]/80 text-[#1b1c1a] hover:bg-[#fbf9f5]'
                                  }`}
                                >
                                  <Icon className="h-3.5 w-3.5" />
                                  <span>{p.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                          <div className="space-y-2 rounded-xl bg-[#fbf9f5]/50 p-3.5 shadow-sm">
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1 text-xs font-semibold text-[#1b1c1a]">
                                <Droplets className="h-3.5 w-3.5 text-[#56642b]" />
                                Target Air Harian
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              {[1.5, 2.0, 2.5].map((liters) => (
                                <button
                                  key={liters}
                                  type="button"
                                  onClick={() => setTargetWater(liters)}
                                  className={`cursor-pointer rounded-full py-1.5 text-center text-xs font-semibold shadow-sm transition ${
                                    targetWater === liters
                                      ? 'bg-[#56642b] text-[#fbf9f5]'
                                      : 'bg-[#fbf9f5]/90 text-[#1b1c1a] hover:bg-[#fbf9f5]'
                                  }`}
                                >
                                  {liters.toFixed(1)} L
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2 rounded-xl bg-[#fbf9f5]/50 p-3.5 shadow-sm">
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1 text-xs font-semibold text-[#1b1c1a]">
                                <Moon className="h-3.5 w-3.5 text-[#8b4c50]" />
                                Durasi Tidur
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {[7, 8].map((hrs) => (
                                <button
                                  key={hrs}
                                  type="button"
                                  onClick={() => setTargetSleep(hrs)}
                                  className={`cursor-pointer rounded-full py-1.5 text-center text-xs font-semibold shadow-sm transition ${
                                    targetSleep === hrs
                                      ? 'bg-[#56642b] text-[#fbf9f5]'
                                      : 'bg-[#fbf9f5]/90 text-[#1b1c1a] hover:bg-[#fbf9f5]'
                                  }`}
                                >
                                  {hrs} Jam
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 pt-1">
                          <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                            Komitmen Denda Virtual
                          </label>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {[
                              { tier: 'Tanpa Denda', amount: 0, sub: 'Tanpa tabungan' },
                              { tier: 'Pemula', amount: 10000, sub: 'per target' },
                              { tier: 'Ideal', amount: 25000, sub: 'per target' },
                              { tier: 'Teguh', amount: 50000, sub: 'per target' },
                            ].map((card) => {
                              const active = penaltyRate === card.amount;
                              return (
                                <button
                                  key={card.tier}
                                  type="button"
                                  onClick={() => setPenaltyRate(card.amount)}
                                  className={`cursor-pointer rounded-xl p-2.5 text-center transition ${
                                    active
                                      ? 'bg-[#56642b] text-[#fbf9f5] shadow-md ring-2 ring-[#fbf9f5]/60'
                                      : 'bg-[#fbf9f5]/80 text-[#1b1c1a] shadow-sm hover:bg-[#fbf9f5]'
                                  }`}
                                >
                                  <span
                                    className={`block text-[10px] font-semibold ${
                                      active ? 'text-[#fbf9f5]/80' : 'text-[#46483c]'
                                    }`}
                                  >
                                    {card.tier}
                                  </span>
                                  <span className="mt-0.5 block font-display text-sm font-semibold tabular-nums">
                                    {formatRupiah(card.amount)}
                                  </span>
                                  <span
                                    className={`block text-[10px] ${
                                      active ? 'text-[#fbf9f5]/80' : 'text-[#76786b]'
                                    }`}
                                  >
                                    {card.sub}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#56642b] py-3 text-sm font-semibold text-[#fbf9f5] shadow-lg transition hover:bg-[#3e4c16] active:scale-[0.98] disabled:opacity-60"
                      >
                        <span>
                          {loading
                            ? 'Mendaftarkan Akun...'
                            : role === 'member'
                              ? 'Lanjutkan ke Onboarding'
                              : 'Daftar Akun'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleSubmitLogin} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                        Username Unik atau Email
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-[#46483c]">
                          <User className="h-4 w-4" />
                        </span>
                        <input
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="username_anda atau email@domain.com"
                          className="w-full rounded-full bg-[#fbf9f5]/90 py-3 pr-4 pl-10 text-sm text-[#1b1c1a] placeholder-[#76786b] shadow-sm transition focus:bg-[#fbf9f5] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="ml-1 block text-xs font-semibold text-[#1b1c1a]">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-[#46483c]">
                          <Lock className="h-4 w-4" />
                        </span>
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className="w-full rounded-full bg-[#fbf9f5]/90 py-3 pr-4 pl-10 text-sm text-[#1b1c1a] placeholder-[#76786b] shadow-sm transition focus:bg-[#fbf9f5] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#56642b] py-3 text-sm font-semibold text-[#fbf9f5] shadow-lg transition hover:bg-[#3e4c16] active:scale-[0.98] disabled:opacity-60"
                      >
                        <span>{loading ? 'Memverifikasi...' : 'Masuk ke Harvesting.Health'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="pt-2 text-center text-xs text-[#1b1c1a]/85">
                      Belum memiliki akun?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setMode('register');
                        }}
                        className="cursor-pointer font-semibold text-[#3e4c16] underline"
                      >
                        Daftar Akun Baru
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>

      </main>
    </div>
  );
};
