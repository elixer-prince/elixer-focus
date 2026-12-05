import TimeFormatContainer from "@/features/settings/time-format/components/TimeFormatContainer";

const TimeFormatSettings = () => {
  const now = new Date();
  const hours12 = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  const hours24 = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  return (
    <section className="size-full max-w-3xl">
      <header className="mb-8">
        <h1 className="text-base-content mb-1 text-2xl font-semibold tracking-tight">
          Time Format
        </h1>
        <p className="text-base-content/70 text-sm sm:text-base">
          Choose how time is displayed across the app. Changes apply
          immediately.
        </p>
      </header>

      <section className="card border-base-300/60 bg-base-200 border shadow-sm">
        <div className="card-body p-5 sm:p-6">
          <h2 className="card-title text-base">Clock format</h2>
          <p className="text-base-content/70 mb-4 text-sm">
            This affects all time displays including the navbar clock, timer,
            session history, and journal entries.
          </p>
          <TimeFormatContainer />
        </div>
      </section>

      <section className="card border-base-300/60 bg-base-200 mt-6 border shadow-sm">
        <div className="card-body p-5 sm:p-6">
          <h2 className="card-title text-base">Preview</h2>
          <p className="text-base-content/70 mb-4 text-sm">
            Current time in the selected format:
          </p>
          <div className="flex flex-col gap-3 font-mono text-lg">
            <div className="bg-base-300 rounded-box flex items-center gap-4 p-3">
              <span className="text-base-content/60 font-medium">12 Hour:</span>
              <span className="font-bold">{hours12}</span>
            </div>
            <div className="bg-base-300 rounded-box flex items-center gap-4 p-3">
              <span className="text-base-content/60 font-medium">24 Hour:</span>
              <span className="font-bold">{hours24}</span>
            </div>
          </div>
        </div>
      </section>
    </section>
  );
};

export default TimeFormatSettings;
