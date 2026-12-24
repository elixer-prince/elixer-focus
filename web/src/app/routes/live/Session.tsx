import CountdownTimerContainer from "@/features/countdown-timer/components/Index";
import { useParams } from "react-router";
import usePageTitle from "@/hooks/usePageTitle";

const SessionRoute = () => {
  const { id } = useParams();
  const { updatePageTitle } = usePageTitle();
  updatePageTitle("Elixer Focus - Session");

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 p-4">
      <h1 className="text-2xl font-bold">Session {id}</h1>
      <p className="text-base-content/60">Broadcaster's timer</p>
      <CountdownTimerContainer />
    </div>
  );
};

export default SessionRoute;
