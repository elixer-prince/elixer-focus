import "@/app/index.css";
import Provider from "@/app/provider";
import { router } from "@/app/router";
import { Analytics } from "@vercel/analytics/react";
import { RouterProvider } from "react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const isDesktopRenderer = window.location.protocol === "app:";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider>
      <RouterProvider router={router} />
      {!isDesktopRenderer && <Analytics />}
    </Provider>
  </StrictMode>,
);
