import { vi } from "vitest";
import { createElement } from "react";
import { matchRoutes, Navigate } from "react-router";
import NotFoundRoute from "@/app/routes/404";

vi.mock("@atomic-editor/editor", () => ({
  AtomicCodeMirrorEditor: () => null,
}));

import { createAppRoutes, router } from "@/app/router";

const getMatchedRoute = (pathname: string) => {
  const matches = matchRoutes(router.routes, pathname);
  return matches?.[matches.length - 1]?.route;
};

describe("application routes", () => {
  it("registers the design preview only in development", () => {
    expect(
      matchRoutes(createAppRoutes(false), "/dev/design-preview"),
    ).toBeNull();
    expect(
      matchRoutes(createAppRoutes(true), "/dev/design-preview")?.some(
        ({ route }) => route.id === "design-preview",
      ),
    ).toBe(true);
  });
  it("registers all personal pages under the default app layout", () => {
    const personalPaths = [
      "/my/profile",
      "/my/journal",
      "/my/timer",
      "/my/brain-dump",
      "/my/calendar",
    ];

    personalPaths.forEach((pathname) => {
      const matches = matchRoutes(router.routes, pathname);

      expect(matches?.[0]?.route.path).toBe("/");
      expect(matches?.some(({ route }) => route.path === "my")).toBe(true);
      expect(matches?.[matches.length - 1]?.route.element).toBeDefined();
    });
  });

  it.each([
    ["/profile", "/my/profile"],
    ["/journal", "/my/journal"],
    ["/calendar", "/my/calendar"],
    ["/my", "/my/profile"],
  ])("replaces %s with %s", (pathname, destination) => {
    expect(getMatchedRoute(pathname)?.element).toEqual(
      createElement(Navigate, { to: destination, replace: true }),
    );
  });

  it("renders the existing not found page for unknown personal paths", () => {
    expect(getMatchedRoute("/my/unknown")?.element).toEqual(
      createElement(NotFoundRoute),
    );
  });

  it.each(["/my/tasks", "/tasks"])(
    "opens the shared task drawer from the %s legacy route",
    (pathname) => {
      expect(getMatchedRoute(pathname)?.element).toEqual(
        createElement(Navigate, {
          to: "/",
          replace: true,
          state: { openTaskDrawer: true },
        }),
      );
    },
  );

  it("registers the temporary API connection check under the app layout", () => {
    const matches = matchRoutes(router.routes, "/connection-check");

    expect(matches?.[0]?.route.path).toBe("/");
    expect(matches?.[matches.length - 1]?.route.path).toBe("connection-check");
  });

  it("redirects the legacy timer path to the personal timer page", () => {
    expect(getMatchedRoute("/timer")?.element).toEqual(
      createElement(Navigate, { to: "/my/timer", replace: true }),
    );
  });

  it("registers a timer page under the personal route group", () => {
    const matches = matchRoutes(router.routes, "/my/timer");

    expect(matches?.[0]?.route.path).toBe("/");
    expect(matches?.some(({ route }) => route.path === "my")).toBe(true);
    expect(getMatchedRoute("/my/timer")?.element).toBeDefined();
  });

  it("registers namespaced other user profile routes under the app layout", () => {
    const matches = matchRoutes(router.routes, "/u/alice/profile");

    expect(matches?.[0]?.route.path).toBe("/");
    expect(getMatchedRoute("/u/alice/profile")).toBeDefined();
    expect(getMatchedRoute("/alice/profile")).toBeUndefined();
  });

  it("keeps the home, authentication, and settings route groups", () => {
    expect(getMatchedRoute("/")).toBeDefined();
    expect(getMatchedRoute("/auth/login")).toBeDefined();
    expect(getMatchedRoute("/auth/signup")).toBeDefined();
    expect(getMatchedRoute("/auth/verify-email")).toBeDefined();
    expect(getMatchedRoute("/auth/forgot-password")).toBeDefined();
    expect(getMatchedRoute("/auth/reset-password")).toBeDefined();
    expect(getMatchedRoute("/settings")).toBeDefined();
    expect(getMatchedRoute("/settings/themes")).toBeDefined();
    expect(getMatchedRoute("/settings/timer")).toBeDefined();
    expect(getMatchedRoute("/settings/calendar")).toBeDefined();
    expect(getMatchedRoute("/someone/profile")).toBeUndefined();
  });
});
