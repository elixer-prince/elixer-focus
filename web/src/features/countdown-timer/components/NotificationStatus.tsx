import useNotification from "@/features/countdown-timer/hooks/useNotification";
import { useTimerRunning } from "@/features/countdown-timer/stores/countdown-store";
import { getNotificationSettingsInstruction } from "@/utils/browser";
import { MdClose, MdNotificationsOff } from "react-icons/md";

export type IdleReminderNotificationStatus = {
  notificationPermission: NotificationPermission;
  notificationFailed: boolean;
  clearNotificationFailed: () => void;
  requestNotificationPermission: () => Promise<void>;
};

const NotificationStatus = ({
  idleReminderStatus,
}: {
  idleReminderStatus?: IdleReminderNotificationStatus;
}) => {
  const timerRunning = useTimerRunning();
  const {
    notificationPermission,
    notificationFailed,
    clearNotificationFailed,
    requestNotificationPermission,
  } = useNotification();

  if (idleReminderStatus) {
    if (
      idleReminderStatus.notificationPermission === "granted" &&
      !idleReminderStatus.notificationFailed
    ) {
      return null;
    }

    const systemSettingsPath = getNotificationSettingsInstruction();
    return (
      <div className="alert alert-warning text-sm" role="status">
        <MdNotificationsOff size={18} aria-hidden="true" />
        <span>
          {idleReminderStatus.notificationFailed
            ? `The desktop reminder could not be delivered. No retry will be made for this idle interval. Check your browser settings and ${systemSettingsPath}.`
            : "Desktop notifications are not enabled. Start a timer to be asked for permission."}
        </span>
        {idleReminderStatus.notificationFailed && (
          <button
            className="btn btn-ghost min-h-11 min-w-11"
            aria-label="Dismiss notification status"
            onClick={idleReminderStatus.clearNotificationFailed}
          >
            <MdClose aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>
    );
  }

  // Show a warning while the timer runs and notifications are not available.
  const shouldShowWarning =
    timerRunning && notificationPermission !== "granted";

  const systemSettingsPath = getNotificationSettingsInstruction();

  // Show a failure message after the timer ends if the notification couldn't send.
  if (notificationFailed) {
    return (
      <div className="alert alert-error max-w-150 text-sm" role="alert">
        <MdNotificationsOff size={18} aria-hidden="true" />
        <span>
          Desktop notification was not sent.{" "}
          <strong>
            Enable notifications in your browser settings for this site, and in{" "}
            {systemSettingsPath}.
          </strong>
        </span>
        <button
          className="btn btn-ghost min-h-11 min-w-11"
          aria-label="Dismiss notification status"
          onClick={clearNotificationFailed}
        >
          <MdClose aria-hidden="true" className="size-5" />
        </button>
      </div>
    );
  }

  if (!shouldShowWarning) return null;

  return (
    <div
      className="alert alert-warning max-w-150 text-sm duration-1000 motion-safe:animate-pulse"
      role="alert"
    >
      <MdNotificationsOff size={18} aria-hidden="true" />
      <span>
        Desktop notifications are disabled. You won&apos;t be notified when the
        timer ends.
      </span>
      <button
        className="btn btn-primary min-h-11"
        onClick={requestNotificationPermission}
      >
        Enable Notifications
      </button>
      <span className="text-base-content/70 text-sm">
        or enable in your browser settings and {systemSettingsPath}
      </span>
    </div>
  );
};

export default NotificationStatus;
