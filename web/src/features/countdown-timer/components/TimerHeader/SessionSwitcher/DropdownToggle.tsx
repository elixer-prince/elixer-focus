import { ChevronDown } from "lucide-react";
import { useLastCompletedSession } from "@/features/countdown-timer/stores/session-history-store";

const DropdownButton = () => {
  const lastCompletedSession = useLastCompletedSession();

  return (
    <button
      type="button"
      tabIndex={0}
      disabled={lastCompletedSession !== null}
      className="session-dropdown__toggle btn btn-soft from-primary/10 btn-ghost border-b-primary/50 border-b bg-linear-to-t"
    >
      Switch Session
      <ChevronDown size={24} />
    </button>
  );
};

export default DropdownButton;
