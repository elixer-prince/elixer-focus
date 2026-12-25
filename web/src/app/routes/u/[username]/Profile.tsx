import NotFoundRoute from "@/app/routes/404";
import DemoProfileAvatar from "@/app/components/DemoProfileAvatar";
import { getDemoProfile } from "@/app/data/demo-profiles";
import { Spinner } from "@/components/ui";
import { useAuth } from "@/features/auth/hooks/useAuth";
import usePageTitle from "@/hooks/usePageTitle";
import { Navigate, useLocation, useParams } from "react-router";

const presenceLabel = (presence: string) =>
  presence.charAt(0).toUpperCase() + presence.slice(1);

const presenceColorClass = (presence: string) => {
  if (presence === "focusing" || presence === "online") return "bg-success";
  if (presence === "idle") return "bg-warning";
  return "bg-base-content/40";
};

const OtherUserProfileRoute = () => {
  const { user, sessionStatus } = useAuth();
  const location = useLocation();
  const { username } = useParams();
  const profile = getDemoProfile(username);
  const { updatePageTitle } = usePageTitle();

  if (sessionStatus === "checking") {
    return (
      <div
        className="flex min-h-64 items-center justify-center gap-3"
        role="status"
      >
        <Spinner aria-hidden="true" size="lg" />
        <span>Checking your sign in…</span>
      </div>
    );
  }

  if (sessionStatus !== "authenticated" || !user) {
    return <Navigate to="/auth/login" replace state={{ from: location }} />;
  }

  if (!profile) return <NotFoundRoute />;

  updatePageTitle(`Elixer Focus - ${profile.displayName}`);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8 max-sm:px-4">
      <header className="space-y-2">
        <p className="text-base-content/70 text-sm font-semibold tracking-wide uppercase">
          Community
        </p>
        <h1 className="text-base-content text-3xl font-bold">Profile</h1>
        <p className="text-base-content/60 max-w-2xl">
          Get to know the person behind this profile.
        </p>
      </header>

      <article
        aria-labelledby="other-profile-name"
        className="bg-base-100 border-base-300 rounded-box space-y-6 border p-6 shadow-sm transition-colors duration-500 sm:p-8"
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <DemoProfileAvatar
            alt={`${profile.displayName}'s profile picture`}
            className="bg-primary/10 text-primary flex size-24 shrink-0 items-center justify-center rounded-full text-2xl font-semibold sm:size-28"
            fallbackText={profile.displayName.charAt(0)}
            username={profile.username}
          />

          <div className="min-w-0 flex-1">
            <p className="text-base-content/70 mb-1 text-sm font-semibold tracking-wide uppercase">
              Community profile
            </p>
            <h2
              className="text-base-content text-2xl font-bold break-words sm:text-3xl"
              id="other-profile-name"
            >
              {profile.displayName}
            </h2>
            <p
              aria-label={`Presence: ${presenceLabel(profile.presence)}`}
              className="text-base-content/70 mt-3 inline-flex items-center gap-2 text-sm font-medium"
            >
              <span
                aria-hidden="true"
                className={`size-2.5 rounded-full ${presenceColorClass(profile.presence)}`}
              />
              {presenceLabel(profile.presence)}
            </p>
          </div>
        </div>

        <section className="border-base-300 space-y-2 border-t pt-5">
          <h3 className="text-base-content text-lg font-semibold">About</h3>
          <p className="text-base-content/70 max-w-2xl whitespace-pre-wrap">
            {profile.bio}
          </p>
        </section>
      </article>
    </div>
  );
};

export default OtherUserProfileRoute;
