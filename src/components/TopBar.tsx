import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  Camera,
  Check,
  Home,
  Leaf,
  LogOut,
  Plus,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { AppNotification, UserProfile } from '../types';

export type ActiveTab =
  | 'beranda'
  | 'jadwal'
  | 'analitik'
  | 'komunitas'
  | 'polaroid'
  | 'petugas';

interface TopBarProps {
  user: UserProfile;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  notifications: AppNotification[];
  onMarkNotificationsRead: () => void;
  onLogout: () => void;
  onQuickReport?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  user,
  activeTab,
  onSelectTab,
  notifications,
  onMarkNotificationsRead,
  onLogout,
  onQuickReport,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleToggleNotif = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setAccountOpen(false);
    if (next && unreadCount > 0) {
      onMarkNotificationsRead();
    }
  };

  return (
    <>
      {/* Fixed Frosted Top Header (Stitch Botanical Style) */}
      <header className="fixed top-0 left-0 right-0 z-40 h-20 bg-[#fbf9f5]/85 backdrop-blur-xl shadow-[0_1px_12px_rgba(27,28,26,0.05)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
          {/* Left: Botanical Leaf Badge + Serif Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('beranda')}
            className="flex items-center gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#56642b]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#8a9a5b]/20 text-[#56642b] shrink-0">
              <Leaf className="h-5 w-5" />
            </span>
            <span className="font-display text-2xl font-bold tracking-tight text-[#56642b] whitespace-nowrap">
              Harvesting.Health
            </span>
          </button>

          {/* Right: Notification Bell + User Profile Pill */}
          <div className="relative flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleToggleNotif}
              aria-label="Notifikasi"
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#f5f3ef] text-[#46483c] hover:bg-[#efeeea] transition-colors cursor-pointer"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#8b4c50] px-1 text-[10px] font-bold text-white tabular-nums shadow-xs">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setAccountOpen(!accountOpen);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2.5 rounded-full bg-[#ffffff] py-1.5 pl-1.5 pr-4 text-xs font-semibold text-[#1b1c1a] shadow-sm hover:bg-[#f5f3ef] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#56642b] text-white">
                <User className="h-3.5 w-3.5" />
              </span>
              <span className="max-w-[130px] truncate">@{user.username}</span>
            </button>

            {/* Stitch Flyout Notification Card */}
            {notifOpen && (
              <div
                id="notification-card"
                className="absolute right-0 top-14 z-50 w-90 max-w-[92vw] overflow-hidden rounded-[2rem] bg-[#ffffff] shadow-2xl"
              >
                <div className="flex items-center justify-between bg-[#f5f3ef] px-5 py-4">
                  <div>
                    <span className="font-display text-lg font-semibold text-[#1b1c1a]">
                      Notifikasi
                    </span>
                  </div>
                  <span className="rounded-full bg-[#d9eaa3] px-2.5 py-0.5 text-[11px] font-semibold text-[#161f00] tabular-nums">
                    {notifications.length}
                  </span>
                </div>
                {notifications.length === 0 ? (
                  <p className="px-5 py-8 text-center text-xs text-[#76786b]">
                    Belum ada pemberitahuan baru hari ini.
                  </p>
                ) : (
                  <div className="max-h-80 space-y-2.5 overflow-y-auto p-4">
                    {notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        className="rounded-[1.25rem] bg-[#fbf9f5] p-3.5 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1b1c1a]">
                            {n.title}
                          </span>
                          <span className="font-mono-tabular text-[10px] text-[#76786b]">
                            {n.created_at.slice(11, 16)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#46483c]">
                          {n.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Account Dropdown Card */}
            {accountOpen && (
              <div className="absolute right-0 top-14 z-50 w-72 overflow-hidden rounded-[2rem] bg-[#ffffff] p-5 shadow-2xl">
                <div className="rounded-[1.5rem] bg-[#f5f3ef] p-4">
                  <p className="text-sm font-semibold text-[#1b1c1a]">
                    @{user.username}
                  </p>
                  <p className="mt-0.5 text-xs text-[#76786b]">
                    Alias Komunitas: {user.community_alias}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-[#46483c]">Status Komitmen</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#d9eaa3] px-2.5 py-0.5 font-semibold text-[#161f00]">
                      <Check className="h-3 w-3" /> Aktif
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAccountOpen(false);
                    onLogout();
                  }}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#ffdada] px-4 py-2.5 text-xs font-semibold text-[#380b10] hover:bg-[#f8afb6] transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar / Ganti Akun
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Floating Bottom Pill Navigation (Stitch Beranda Style) */}
      <nav
        aria-label="Navigasi utama"
        className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 sm:gap-2 rounded-full border border-[#c6c8b8]/35 bg-[#fbf9f5]/92 px-3 sm:px-5 py-2 shadow-2xl backdrop-blur-xl"
      >
        <button
          type="button"
          onClick={() => onSelectTab('beranda')}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'beranda'
              ? 'bg-[#d9eaa3] text-[#161f00] shadow-xs'
              : 'text-[#46483c] hover:bg-[#f5f3ef]'
          }`}
        >
          <Home className="h-4 w-4" />
          <span className="hidden sm:inline">Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('jadwal')}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'jadwal'
              ? 'bg-[#d9eaa3] text-[#161f00] shadow-xs'
              : 'text-[#46483c] hover:bg-[#f5f3ef]'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          <span className="hidden sm:inline">Jadwal</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('polaroid')}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'polaroid'
              ? 'bg-[#d9eaa3] text-[#161f00] shadow-xs'
              : 'text-[#46483c] hover:bg-[#f5f3ef]'
          }`}
        >
          <Camera className="h-4 w-4" />
          <span className="hidden sm:inline">Recap</span>
        </button>

        {/* Central Quick-Log '+' Action Button */}
        <button
          type="button"
          onClick={() => {
            if (onQuickReport) {
              onQuickReport();
            } else {
              onSelectTab('beranda');
            }
          }}
          aria-label="Catat laporan harian cepat"
          title="Catat Laporan Harian"
          className="mx-1 flex h-11 w-11 items-center justify-center rounded-full bg-[#56642b] text-white shadow-lg hover:bg-[#3e4c16] hover:scale-105 transition-all cursor-pointer shrink-0"
        >
          <Plus className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('analitik')}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'analitik'
              ? 'bg-[#d9eaa3] text-[#161f00] shadow-xs'
              : 'text-[#46483c] hover:bg-[#f5f3ef]'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span className="hidden sm:inline">Analitik</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('komunitas')}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'komunitas'
              ? 'bg-[#d9eaa3] text-[#161f00] shadow-xs'
              : 'text-[#46483c] hover:bg-[#f5f3ef]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span className="hidden sm:inline">Komunitas</span>
        </button>
      </nav>
    </>
  );
};

export const BotanicalFooter: React.FC = () => (
  <footer className="mt-12 bg-[#ffffff] py-8 pb-28">
    <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-6 sm:flex-row sm:px-8">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f5f3ef] text-[#56642b]">
          <Sparkles className="h-4 w-4" />
        </span>
        <p className="font-display text-base font-bold text-[#56642b]">
          Harvesting.Health
        </p>
      </div>
      <p className="text-xs text-[#76786b]">Healthy Lifestyle Tracker</p>
    </div>
  </footer>
);
