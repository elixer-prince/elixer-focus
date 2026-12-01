import axios from "axios";
import axiosClient from "@/config/axios";
import { Button } from "@/components/ui";
import { useState } from "react";

const ConnectionCheckRoute = () => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const checkConnection = async () => {
    setLoading(true);
    setResult(null);

    try {
      const response = await axiosClient.post("/health");
      setResult(
        JSON.stringify(
          { status: response.status, data: response.data },
          null,
          2,
        ),
      );
    } catch (error) {
      const details =
        axios.isAxiosError(error) && error.response
          ? { status: error.response.status, data: error.response.data }
          : { error: error instanceof Error ? error.message : String(error) };
      setResult(JSON.stringify(details, null, 2));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-semibold">
          Temporary API connection check
        </h1>
        <p className="text-base-content/70 mt-2">
          Send a POST request to the configured API health endpoint and display
          its response here. This checks API reachability, not database access.
        </p>
      </div>
      <p>
        API base URL: <code>{axiosClient.defaults.baseURL}</code>
      </p>
      <Button onClick={checkConnection} loading={loading}>
        Check API connection
      </Button>
      {result !== null && (
        <pre
          aria-label="API response"
          aria-live="polite"
          className="rounded-box bg-base-200 overflow-x-auto p-4 text-sm"
          role="status"
        >
          {result}
        </pre>
      )}
    </main>
  );
};

export default ConnectionCheckRoute;
