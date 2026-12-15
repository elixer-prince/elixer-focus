import CountdownProvider from "@/app/providers/Countdown";
import ConfirmProvider from "@/components/confirm/ConfirmProvider";
import BackgroundLayer from "@/features/backgrounds/components/BackgroundLayer";
import BackgroundUploadStatus from "@/features/backgrounds/components/BackgroundUploadStatus";
import TimerCoordinatorWarning from "@/features/countdown-timer/components/TimerCoordinatorWarning";
import IdleDistractionPrompt from "@/features/countdown-timer/components/IdleDistractionPrompt";
import MusicProvider from "@/app/providers/Music";
import useAutoSyncTimer from "@/features/countdown-timer/hooks/useAutoSyncTimer";
import useCountdownTimer from "@/features/countdown-timer/hooks/useCountdownTimer";
import useIdleReminder from "@/features/countdown-timer/hooks/useIdleReminder";
import { useTimerCoordinatorStatus } from "@/features/countdown-timer/hooks/useTimerCoordinator";
import { AuthProvider } from "@/features/auth/context/AuthContext";
import { useJournalHasHydrated } from "@/features/journal/stores/journal-store";
import useSync from "@/features/sync/hooks/useSync";
import useAppTheme from "@/hooks/useAppTheme";
import { useDate } from "@/hooks/useDate";
import { useLayoutEffect, type PropsWithChildren } from "react";

const GlobalHooks = () => {
  const coordinator = useTimerCoordinatorStatus();
  useDate();
  useCountdownTimer();
  const idleReminderNotificationStatus = useIdleReminder();
  useAutoSyncTimer();
  useAppTheme();

  useLayoutEffect(() => {
    if (!coordinator.ready) return;
    document.body.classList.add("app-ready");
  }, [coordinator.ready]);

  return (
    <IdleDistractionPrompt
      notificationStatus={idleReminderNotificationStatus}
    />
  );
};

const JournalHydrationGate = ({ children }: PropsWithChildren) => {
  const journalHasHydrated = useJournalHasHydrated();

  if (!journalHasHydrated) {
    return (
      <div className="text-base-content p-8" role="status">
        Loading your local data...
      </div>
    );
  }

  return <>{children}</>;
};

const SyncHooks = () => {
  useSync();
  return null;
};

const Provider = ({ children }: PropsWithChildren) => {
  return (
    <AuthProvider>
      <CountdownProvider>
        <ConfirmProvider>
          <MusicProvider>
            <div className="relative isolate min-h-screen">
              <BackgroundLayer />
              <div className="relative z-10 min-h-screen">
                <GlobalHooks />
                <JournalHydrationGate>
                  <SyncHooks />
                  {children}
                </JournalHydrationGate>
                <BackgroundUploadStatus />
                <TimerCoordinatorWarning />
              </div>
            </div>
          </MusicProvider>
        </ConfirmProvider>
      </CountdownProvider>
    </AuthProvider>
  );
};

export default Provider;
