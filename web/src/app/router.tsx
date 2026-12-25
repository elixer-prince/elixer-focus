import AuthLayout from "@/app/layout/Auth";
import AppShell from "@/app/layout/AppShell";
import DefaultLayout from "@/app/layout/Default";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import HomeRoute from "@/app/routes/(root)/Index";
import TimerPageRoute from "@/app/routes/my/Timer";
import LivesRoute from "@/app/routes/live/Index";
import SessionRoute from "@/app/routes/live/Session";
import JournalRoute from "@/app/routes/my/Journal";
import ProfileRoute from "@/app/routes/my/Profile";
import OtherUserProfileRoute from "@/app/routes/u/[username]/Profile";
import NotFoundRoute from "@/app/routes/404";
import LoginRoute from "@/app/routes/auth/Login";
import SignUpRoute from "@/app/routes/auth/SignUp";
import VerifyEmailRoute from "@/app/routes/auth/VerifyEmail";
import ForgotPasswordRoute from "@/app/routes/auth/ForgotPassword";
import ResetPasswordRoute from "@/app/routes/auth/ResetPassword";
import ThemeRoute from "@/app/routes/settings/Theme";
import TimerRoute from "@/app/routes/settings/Timer";
import CalendarSettingsRoute from "@/app/routes/settings/Calendar";
import TimeFormatRoute from "@/app/routes/settings/TimeFormat";
import SettingsDialogShell from "@/features/settings/presentation/SettingsDialogShell";
import ConnectionCheckRoute from "@/app/routes/connection-check/Index";
import { Spinner } from "@/components/ui";
import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router";

const CalendarRoute = lazy(() => import("@/app/routes/my/Calendar"));
const BrainDumpRoute = lazy(() => import("@/app/routes/my/BrainDump"));
const DesignPreviewRoute = import.meta.env.DEV
  ? lazy(() => import("@/app/routes/dev/DesignPreview"))
  : null;

const appRoutes: RouteObject[] = [
  {
    path: "/",
    id: "default-app",
    element: (
      <ErrorBoundary>
        <DefaultLayout />
      </ErrorBoundary>
    ),
    errorElement: <NotFoundRoute />,
    children: [
      {
        path: "",
        element: <HomeRoute />,
      },
      {
        path: "timer",
        element: <Navigate to="/my/timer" replace />,
      },
      {
        path: "live",
        children: [
          { index: true, element: <LivesRoute /> },
          { path: ":id", element: <SessionRoute /> },
        ],
      },
      {
        path: "connection-check",
        element: <ConnectionCheckRoute />,
      },
      {
        path: "u/:username/profile",
        element: <OtherUserProfileRoute />,
      },
      {
        path: "my",
        children: [
          {
            index: true,
            element: <Navigate to="/my/profile" replace />,
          },
          {
            path: "profile",
            element: <ProfileRoute />,
          },
          {
            path: "journal",
            element: <JournalRoute />,
          },
          {
            path: "timer",
            element: <TimerPageRoute />,
          },
          {
            path: "brain-dump",
            element: (
              <Suspense
                fallback={
                  <div
                    className="flex min-h-64 items-center justify-center gap-3"
                    role="status"
                  >
                    <Spinner aria-hidden="true" size="lg" />
                    <span className="sr-only">Loading Brain dump…</span>
                  </div>
                }
              >
                <BrainDumpRoute />
              </Suspense>
            ),
          },
          {
            path: "calendar",
            element: (
              <Suspense
                fallback={
                  <div
                    className="flex min-h-64 items-center justify-center gap-3"
                    role="status"
                  >
                    <Spinner aria-hidden="true" size="lg" />
                    <span className="sr-only">Loading Calendar…</span>
                  </div>
                }
              >
                <CalendarRoute />
              </Suspense>
            ),
          },
          {
            path: "tasks",
            element: (
              <Navigate to="/" replace state={{ openTaskDrawer: true }} />
            ),
          },
          {
            path: "*",
            element: <NotFoundRoute />,
          },
        ],
      },
      {
        path: "profile",
        element: <Navigate to="/my/profile" replace />,
      },
      {
        path: "journal",
        element: <Navigate to="/my/journal" replace />,
      },
      {
        path: "calendar",
        element: <Navigate to="/my/calendar" replace />,
      },
      {
        path: "tasks",
        element: <Navigate to="/" replace state={{ openTaskDrawer: true }} />,
      },
      {
        path: "settings",
        element: <SettingsDialogShell />,
        children: [
          {
            path: "",
            element: <ProfileRoute />,
          },
          {
            path: "themes",
            element: <ThemeRoute />,
          },
          {
            path: "timer",
            element: <TimerRoute />,
          },
          {
            path: "calendar",
            element: <CalendarSettingsRoute />,
          },
          {
            path: "time-format",
            element: <TimeFormatRoute />,
          },
        ],
      },
    ],
  },
  {
    path: "/auth",
    id: "auth",
    element: (
      <ErrorBoundary>
        <AuthLayout />
      </ErrorBoundary>
    ),
    children: [
      {
        path: "login",
        element: <LoginRoute />,
      },
      {
        path: "signup",
        element: <SignUpRoute />,
      },
      {
        path: "verify-email",
        element: <VerifyEmailRoute />,
      },
      {
        path: "forgot-password",
        element: <ForgotPasswordRoute />,
      },
      {
        path: "reset-password",
        element: <ResetPasswordRoute />,
      },
    ],
  },
];

export const createAppRoutes = (isDevelopment: boolean): RouteObject[] => [
  {
    path: "/",
    element: <AppShell />,
    children: [
      ...appRoutes,
      ...(isDevelopment && DesignPreviewRoute
        ? [
            {
              id: "design-preview",
              path: "dev/design-preview",
              element: (
                <Suspense
                  fallback={
                    <div
                      className="flex min-h-64 items-center justify-center gap-3"
                      role="status"
                    >
                      <Spinner aria-hidden="true" size="lg" />
                      <span className="sr-only">Loading design preview…</span>
                    </div>
                  }
                >
                  <DesignPreviewRoute />
                </Suspense>
              ),
            },
          ]
        : []),
    ],
  },
];

export const router = createBrowserRouter(createAppRoutes(import.meta.env.DEV));
