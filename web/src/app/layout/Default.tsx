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
import TaskDrawer from "@/features/tasks/components/TaskDrawer/Index";
import TaskDrawerProvider from "@/features/tasks/context/TaskDrawerProvider";
import { useCallback, useEffect, useState } from "react";
import { Toaster } from "react-hot-toast";
import {
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigate,
} from "react-router";

const DefaultLayout = () => {
  const [isTaskDrawerOpen, setIsTaskDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const openTaskDrawer = useCallback(() => setIsTaskDrawerOpen(true), []);
  const closeTaskDrawer = useCallback(() => setIsTaskDrawerOpen(false), []);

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

  useEffect(() => {
    const navigationState = location.state as {
      openTaskDrawer?: boolean;
    } | null;
    if (!navigationState?.openTaskDrawer) return;

    openTaskDrawer();
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: null,
    });
  }, [location, navigate, openTaskDrawer]);

  return (
    <>
      <ScrollRestoration />
      <Navbar hasSidebar />

      <Sidebar />

      <Toaster />

      <TimerModal />

      <SessionReflectionModal />

      <main className="main mt-(--navbar-height) mb-(--music-player-height) transition-[margin-left,color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to] duration-500 md:mb-0 md:ml-(--default-sidebar-width)">
        <AuthStorageNotice />
        <TaskDrawerProvider value={openTaskDrawer}>
          <Outlet />
        </TaskDrawerProvider>
      </main>

      <TaskDrawer isOpen={isTaskDrawerOpen} onClose={closeTaskDrawer} />
    </>
  );
};

export default DefaultLayout;
