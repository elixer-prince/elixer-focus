import { Link } from "react-router";
import DemoProfileAvatar from "@/app/components/DemoProfileAvatar";
import usePageTitle from "@/hooks/usePageTitle";

const fakeLives = [
  {
    id: "1",
    broadcaster: "alice",
    status: "focusing" as const,
    task: "Deep work",
    sessionType: "focus",
  },
  {
    id: "2",
    broadcaster: "carol",
    status: "focusing" as const,
    task: "Studying",
    sessionType: "short break",
  },
];

const LiveRoute = () => {
  const { updatePageTitle } = usePageTitle();
  updatePageTitle("Elixer Focus - Live");

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <header className="border-base-300 flex items-center gap-4 border-b pb-4">
        <h1 className="text-xl font-bold">Live</h1>
        <span className="text-base-content/60 ml-auto text-sm">
          Active focus sessions
        </span>
      </header>

      <div className="flex flex-col gap-3">
        {fakeLives.map((live) => (
          <div
            key={live.id}
            className="border-base-300 bg-base-100 hover:border-base-content/20 rounded-xl border p-4 transition-colors"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <DemoProfileAvatar
                  username={live.broadcaster}
                  className="bg-base-200 flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold ring-2 ring-green-500"
                />
                <div>
                  <span className="font-medium">{live.broadcaster}</span>
                  <p className="text-base-content/60 text-xs">
                    {live.task} · {live.sessionType}
                  </p>
                </div>
              </div>
              <Link to={`/live/${live.id}`} className="btn btn-primary btn-sm">
                Join
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default LiveRoute;
