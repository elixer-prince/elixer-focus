import Sidebar from "@/features/ui/navigation/Sidebar/Default/components/Index";
import Navbar from "@/features/ui/navigation/Navbar/components/Index";
import { DEFAULT_THEME } from "@/stores/theme";
import { designPreviewModes, getDesignPreviewMode } from "./designPreviewModes";
import { Link, useSearchParams } from "react-router";

const DesignPreview = () => {
  const [searchParams] = useSearchParams();
  const mode = getDesignPreviewMode(searchParams.toString());
  const showsSidebar = mode === "sidebar" || mode === "shell";
  const showsNavbar = mode === "navbar" || mode === "shell";

  return (
    <div
      className="design-preview bg-base-200 text-base-content min-h-screen"
      data-testid="design-preview"
      data-theme={DEFAULT_THEME}
    >
      {showsNavbar && <Navbar hasSidebar={showsSidebar} />}

      <main
        className={`mt-(--navbar-height) min-h-screen p-4 transition-colors duration-500 md:p-8 ${
          showsSidebar ? "md:ml-(--default-sidebar-width)" : ""
        }`}
      >
        <header className="border-base-content/10 mb-8 flex flex-wrap items-center justify-between gap-4 border-b pb-6">
          <div>
            <h1 className="text-2xl font-semibold">Design preview</h1>
            <p className="text-base-content/70 mt-2">
              Inspect the shared shell components in isolation or together.
            </p>
          </div>

          <nav
            aria-label="Design preview modes"
            className="flex flex-wrap gap-2"
          >
            {designPreviewModes.map(({ value, label }) => (
              <Link
                key={value}
                aria-current={mode === value ? "page" : undefined}
                className={`btn ${
                  mode === value ? "btn-primary" : "btn-ghost"
                }`}
                to={{ search: `?view=${value}` }}
              >
                {label}
              </Link>
            ))}
          </nav>
        </header>

        <section
          aria-label={`${mode} component preview`}
          className="border-base-content/10 bg-base-100 rounded-box min-h-96 border p-6 shadow-sm"
        >
          {showsSidebar && <Sidebar />}
          {mode === "sidebar" && (
            <div className="flex flex-col gap-3">
              <h2 className="text-xl font-medium">Desktop sidebar</h2>
              <p className="text-base-content/70">
                Hover or focus the 72px rail to open navigation over this
                preview. The link area scrolls independently.
              </p>
            </div>
          )}
          {mode === "navbar" && (
            <div className="flex flex-col gap-3">
              <h2 className="text-xl font-medium">Desktop navbar</h2>
              <p className="text-base-content/70">
                The existing controls and routes keep their current order and
                behavior.
              </p>
            </div>
          )}
          {mode === "player" && (
            <div className="flex flex-col gap-3">
              <h2 className="text-xl font-medium">Music player</h2>
              <p className="text-base-content/70">
                The single shared player is shown in its floating position.
              </p>
            </div>
          )}
          {mode === "shell" && (
            <div className="flex min-h-64 flex-col justify-center gap-3">
              <h2 className="text-xl font-medium">Your workspace</h2>
              <p className="text-base-content/70">
                Hover or focus the rail to reveal navigation, then reach the
                compact music control to open the full player card.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default DesignPreview;
