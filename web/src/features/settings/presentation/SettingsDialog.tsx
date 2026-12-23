import { Outlet, useLocation, useNavigate } from "react-router";
import { settingsLinks } from "@/features/ui/navigation/Sidebar/Settings/constants/links";
import { Button } from "@/components/ui";
import { useCallback, useEffect, useRef } from "react";

interface SettingsDialogProps {
  backgroundLocation: string;
  settingsModalDepth: number;
}

const SettingsDialog = ({
  backgroundLocation,
  settingsModalDepth,
}: SettingsDialogProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const currentPath = location.pathname;

  useEffect(() => {
    // Save the element that had focus before the dialog opened
    previousFocus.current = document.activeElement as HTMLElement | null;

    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.showModal();

    // Move focus into the dialog
    const focusable = dialog.querySelector(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ) as HTMLElement | null;
    if (focusable) {
      focusable.focus();
    }

    return () => {
      dialog.close();
      // Restore focus to the control that opened the dialog
      if (previousFocus.current) {
        previousFocus.current.focus();
      }
    };
  }, []);

  // Move focus to the active settings page heading when the destination changes
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open) return;

    const heading = dialog.querySelector(
      "h1, h2, h3, [role='heading']",
    ) as HTMLElement | null;
    if (heading) {
      heading.focus();
    }
  }, [currentPath]);

  const handleClose = useCallback(() => {
    navigate(-settingsModalDepth);
  }, [navigate, settingsModalDepth]);

  const handleLinkClick = useCallback(
    (to: string) => {
      navigate(to, {
        state: {
          backgroundLocation,
          settingsModalDepth: settingsModalDepth + 1,
        },
      });
    },
    [navigate, backgroundLocation, settingsModalDepth],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDialogElement>) => {
      if (event.key === "Escape") {
        handleClose();
      }
    },
    [handleClose],
  );

  const handleBackdropClick = useCallback(
    (event: React.MouseEvent<HTMLDialogElement>) => {
      if (event.target === dialogRef.current) {
        handleClose();
      }
    },
    [handleClose],
  );

  return (
    <dialog
      ref={dialogRef}
      className="modal backdrop-blur-sm"
      aria-label="Settings"
      onClick={handleBackdropClick}
      onKeyDown={handleKeyDown}
    >
      <div className="modal-box max-h-[90vh] w-full overflow-y-auto p-6 sm:flex sm:h-[90vh] sm:max-w-6xl sm:items-start sm:gap-6 sm:overflow-hidden">
        <div className="flex shrink-0 flex-col gap-6">
          <h2 className="text-xl leading-tight font-bold tracking-tight">
            Settings
          </h2>

          <nav aria-label="Settings navigation">
            <ul className="flex flex-col gap-2">
              {settingsLinks.map((link) => (
                <li key={link.to}>
                  <button
                    type="button"
                    onClick={() => handleLinkClick(link.to)}
                    aria-current={currentPath === link.to ? "page" : undefined}
                    className="hover:bg-base-content/10 focus-visible:outline-primary flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors focus-visible:outline-2"
                  >
                    {link.icon}
                    <span className="flex-1">{link.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto sm:h-full">
          <Outlet />
        </div>

        <div className="modal-action mt-6 shrink-0">
          <Button
            type="button"
            color="ghost"
            onClick={handleClose}
            className="min-h-11"
          >
            Close
          </Button>
        </div>
      </div>
    </dialog>
  );
};

export default SettingsDialog;
