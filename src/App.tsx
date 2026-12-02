import { useCallback, useEffect, useState } from 'react';
import { AnalyticsDashboardView } from './components/AnalyticsDashboardView';
import { CommunityConsultationView } from './components/CommunityConsultationView';
import { DailyTrackerView } from './components/DailyTrackerView';
import { OfficerPortalView } from './components/OfficerPortalView';
import { OnboardingQuestionnaire } from './components/OnboardingQuestionnaire';
import { PolaroidRecapView } from './components/PolaroidRecapView';
import { PosterScheduleView } from './components/PosterScheduleView';
import { ActiveTab, BotanicalFooter, TopBar } from './components/TopBar';
import { WelcomeAuthView } from './components/WelcomeAuthView';
import { apiRequest, getStoredToken, setStoredToken } from './lib/api';
import {
  AppNotification,
  CommitmentTransaction,
  DailyChecklistEntry,
  DailyReport,
  UserProfile,
  UserSchedule,
} from './types';

interface DashboardResponse {
  user: UserProfile;
  today: string;
  todayReports: DailyReport[];
  recentReports: DailyReport[];
  notifications: AppNotification[];
  transactions: CommitmentTransaction[];
  schedule: UserSchedule | null;
  todayChecklist: DailyChecklistEntry[];
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('beranda');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [quickModalTick, setQuickModalTick] = useState(0);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest<DashboardResponse>('/api/dashboard');
      setUser(res.user);
      setDashboard(res);
    } catch {
      // ignore dashboard errors when unauthenticated
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }

    apiRequest<{ user: UserProfile }>('/api/auth/me')
      .then(async (res) => {
        setUser(res.user);
        setActiveTab(res.user.role === 'member' ? 'beranda' : 'petugas');
        await loadDashboard();
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setBooting(false));
  }, [loadDashboard]);

  const handleAuthenticated = async (authedUser: UserProfile) => {
    setUser(authedUser);
    setActiveTab(authedUser.role === 'member' ? 'beranda' : 'petugas');
    await loadDashboard();
  };

  const handleOnboardingCompleted = async (updatedUser: UserProfile) => {
    setUser(updatedUser);
    setActiveTab('beranda');
    await loadDashboard();
  };

  const handleMarkNotificationsRead = async () => {
    await apiRequest('/api/notifications/read', { method: 'POST' });
    await loadDashboard();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setDashboard(null);
  };

  const handleQuickReport = () => {
    setActiveTab('beranda');
    setQuickModalTick((t) => t + 1);
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf9f5]">
        <div className="rounded-[2rem] bg-[#f5f3ef] px-10 py-8 text-center shadow-sm">
          <p className="font-display text-3xl font-bold text-[#56642b]">
            Harvesting.Health
          </p>
          <p className="mt-1.5 text-xs text-[#76786b]">
            Menyiapkan pelacak kebiasaan sehat Anda...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <WelcomeAuthView onAuthenticated={handleAuthenticated} />;
  }

  if (user.role === 'member' && !user.onboarding_completed) {
    return (
      <OnboardingQuestionnaire
        user={user}
        onCompleted={handleOnboardingCompleted}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#fbf9f5] text-[#1b1c1a] flex flex-col">
      <TopBar
        user={user}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        notifications={dashboard?.notifications || []}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        onLogout={handleLogout}
        onQuickReport={user.role === 'member' ? handleQuickReport : undefined}
      />

      <main className="flex-1 pt-20">
        {activeTab === 'beranda' && user.role === 'member' && (
          <DailyTrackerView
            user={user}
            today={dashboard?.today || new Date().toISOString().slice(0, 10)}
            todayReports={dashboard?.todayReports || []}
            recentReports={dashboard?.recentReports || []}
            transactions={dashboard?.transactions || []}
            schedule={dashboard?.schedule || null}
            todayChecklist={dashboard?.todayChecklist || []}
            onRefresh={loadDashboard}
            onOpenPolaroid={() => setActiveTab('polaroid')}
            onOpenSchedule={() => setActiveTab('jadwal')}
            quickModalSignal={quickModalTick}
          />
        )}

        {activeTab === 'jadwal' && user.role === 'member' && (
          <PosterScheduleView
            user={user}
            initialSchedule={dashboard?.schedule || null}
            onScheduleSaved={loadDashboard}
            onOpenChecklist={() => setActiveTab('beranda')}
          />
        )}

        {activeTab === 'analitik' && user.role === 'member' && (
          <AnalyticsDashboardView user={user} />
        )}

        {activeTab === 'komunitas' && (
          <CommunityConsultationView
            user={user}
            onUserUpdated={loadDashboard}
          />
        )}

        {activeTab === 'polaroid' && user.role === 'member' && (
          <PolaroidRecapView
            user={user}
            reports={dashboard?.recentReports || []}
          />
        )}

        {(activeTab === 'petugas' || user.role !== 'member') &&
          activeTab !== 'komunitas' && (
            <OfficerPortalView
              user={user}
              onRefreshNotifications={loadDashboard}
            />
          )}
      </main>

      <BotanicalFooter />
    </div>
  );
}
