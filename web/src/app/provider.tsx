import CountdownProvider from "@/app/providers/Countdown";
import ConfirmProvider from "@/components/confirm/ConfirmProvider";
import TimerCoordinatorWarning from "@/features/countdown-timer/components/TimerCoordinatorWarning";
import MusicPlayer from "@/features/music-player/components/Index";
import MusicProvider from "@/app/providers/Music";
import useAutoSyncTimer from "@/features/countdown-timer/hooks/useAutoSyncTimer";
import useCountdownTimer from "@/features/countdown-timer/hooks/useCountdownTimer";
import useIdleReminder from "@/features/countdown-timer/hooks/useIdleReminder";
import { useTimerCoordinatorStatus } from "@/features/countdown-timer/hooks/useTimerCoordinator";
import { AuthProvider } from "@/features/auth/context/AuthContext";
import useSync from "@/features/sync/hooks/useSync";
import useAppTheme from "@/hooks/useAppTheme";
import { useDate } from "@/hooks/useDate";
import { useLayoutEffect, type PropsWithChildren } from "react";

const GlobalHooks = () => {
  const coordinator = useTimerCoordinatorStatus();
  useDate();
  useCountdownTimer();
  useIdleReminder();
  useAutoSyncTimer();
  useAppTheme();
  useSync();

  useLayoutEffect(() => {
    if (!coordinator.ready) return;
    document.body.classList.add("app-ready");
  }, [coordinator.ready]);

  return null;
};

const Provider = ({ children }: PropsWithChildren) => {
  return (
    <AuthProvider>
      <CountdownProvider>
        <ConfirmProvider>
          <MusicProvider>
            <GlobalHooks />
            {children}
            <TimerCoordinatorWarning />
            <MusicPlayer />
          </MusicProvider>
        </ConfirmProvider>
      </CountdownProvider>
    </AuthProvider>
  );
};

export default Provider;
