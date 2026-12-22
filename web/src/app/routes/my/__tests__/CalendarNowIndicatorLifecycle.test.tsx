import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import {
  createMemoryRouter,
  Link,
  Outlet,
  RouterProvider,
  ScrollRestoration,
} from "react-router";

const nowIndicatorLineDidMount = vi.fn();

const CalendarPage = () => (
  <>
    <h1>Calendar route</h1>
    <FullCalendar
      initialView="timeGridDay"
      initialDate={new Date()}
      plugins={[
        dayGridPlugin,
        timeGridPlugin,
        interactionPlugin,
        classicThemePlugin,
      ]}
      headerToolbar={false}
      timeZone="local"
      nowIndicator
      height="auto"
      nowIndicatorLineDidMount={nowIndicatorLineDidMount}
    />
  </>
);

describe("Calendar now indicator lifecycle", () => {
  it("mounts the real now indicator again after returning to the route", async () => {
    nowIndicatorLineDidMount.mockClear();
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <>
              <ScrollRestoration />
              <nav>
                <Link to="/my/calendar">Calendar</Link>
                <Link to="/my/profile">Profile</Link>
              </nav>
              <Outlet />
            </>
          ),
          children: [
            {
              path: "my",
              element: <Outlet />,
              children: [
                { path: "calendar", element: <CalendarPage /> },
                { path: "profile", element: <p>Profile route</p> },
              ],
            },
          ],
        },
      ],
      { initialEntries: ["/my/calendar"] },
    );
    render(
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>,
    );

    await screen.findByRole("heading", { name: "Calendar route" });
    await waitFor(() => expect(nowIndicatorLineDidMount).toHaveBeenCalled());
    const initialMountCount = nowIndicatorLineDidMount.mock.calls.length;

    fireEvent.click(screen.getByRole("link", { name: "Profile" }));
    await screen.findByText("Profile route");
    fireEvent.click(screen.getByRole("link", { name: "Calendar" }));

    await waitFor(() =>
      expect(nowIndicatorLineDidMount.mock.calls.length).toBeGreaterThan(
        initialMountCount,
      ),
    );

    router.dispose();
  }, 15_000);
});
