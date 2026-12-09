import { Link, Outlet, ScrollRestoration } from "react-router";
import NavLogo from "@/features/ui/navigation/NavLogo";

const AuthLayout = () => {
  return (
    <div className="bg-base-200 text-base-content flex min-h-screen flex-col transition-colors duration-500">
      <ScrollRestoration />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <NavLogo className="text-primary" />
        <Link
          className="link link-hover inline-flex min-h-11 items-center text-sm font-medium"
          to="/"
        >
          Back to your workspace
        </Link>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(24rem,0.9fr)] lg:gap-16 lg:px-8">
        <section
          className="hidden space-y-8 lg:block"
          aria-labelledby="auth-story-title"
        >
          <div className="space-y-4">
            <p className="text-primary text-sm font-semibold tracking-wide uppercase">
              A focused workspace
            </p>
            <p
              id="auth-story-title"
              className="max-w-xl text-5xl leading-tight font-bold tracking-tight"
            >
              Make room for the work that matters.
            </p>
            <p className="text-base-content/70 max-w-lg text-lg">
              Plan a task, settle into a focus session, and make steady progress
              at your own pace.
            </p>
          </div>

          <ol className="border-base-content/10 grid gap-4 border-t pt-6 sm:grid-cols-3 lg:grid-cols-1">
            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full font-semibold">
                1
              </span>
              <div>
                <p className="font-semibold">Choose a task</p>
                <p className="text-base-content/70 text-sm">
                  Start with one clear next step.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full font-semibold">
                2
              </span>
              <div>
                <p className="font-semibold">Focus in a session</p>
                <p className="text-base-content/70 text-sm">
                  Give your attention a gentle boundary.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full font-semibold">
                3
              </span>
              <div>
                <p className="font-semibold">Keep your own rhythm</p>
                <p className="text-base-content/70 text-sm">
                  An account is optional for using the app.
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section className="card bg-base-100 border-base-content/10 mx-auto w-full max-w-xl border shadow-xl">
          <div className="card-body p-6 sm:p-8 lg:p-10">
            <Outlet />
          </div>
        </section>
      </main>

      <footer className="text-base-content/60 mx-auto w-full max-w-6xl px-4 pb-6 text-center text-sm sm:px-6 lg:px-8 lg:text-left">
        Your tasks and routines remain available when you use Elixer Focus as a
        guest.
      </footer>
    </div>
  );
};

export default AuthLayout;
