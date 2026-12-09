import TimerModal from "@/features/countdown-timer/components/TimerModal";
import { startCalendarCoordinator } from "@/features/calendar/services/calendar-coordinator";
import SessionReflectionModal from "@/features/journal/components/SessionReflection/Modal";
import {
  startBrainDumpCoordinator,
  startSleepScheduleCoordinator,
} from "@/stores";
import Navbar from "@/features/ui/navigation/Navbar/components/Index";
import AuthStorageNotice from "@/features/auth/components/AuthStorageNotice";
import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import { useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { Outlet, ScrollRestoration } from "react-router";

const DefaultLayout = () => {
  useEffect(() => {
    const stopCalendarCoordinator = startCalendarCoordinator();
    const stopBrainDumpCoordinator = startBrainDumpCoordinator();
    const stopSleepScheduleCoordinator = startSleepScheduleCoordinator();

    return () => {
      stopCalendarCoordinator();
      stopBrainDumpCoordinator();
      stopSleepScheduleCoordinator();
    };
  }, []);

  return (
    <>
      <ScrollRestoration />
      <Navbar />

      <Sidebar />

      <Toaster />

      <TimerModal />

      <SessionReflectionModal />

      <main className="main mt-(--navbar-height) mb-(--music-player-height) transition-colors duration-500 md:ml-(--sidebar-width)">
        <AuthStorageNotice />
        <Outlet />
      </main>
    </>
  );
};

export default DefaultLayout;
