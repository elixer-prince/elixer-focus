const apiUrl = process.env.VITE_BASE_API_URL?.trim();

if (!apiUrl) {
  console.error(
    "VITE_BASE_API_URL must be set to the deployed Laravel API origin before building the desktop renderer.",
  );
  process.exit(1);
}

let parsedApiUrl;

try {
  parsedApiUrl = new URL(apiUrl);
} catch {
  console.error("VITE_BASE_API_URL must be a valid HTTPS origin.");
  process.exit(1);
}

if (
  parsedApiUrl.protocol !== "https:" ||
  parsedApiUrl.pathname !== "/" ||
  parsedApiUrl.search !== "" ||
  parsedApiUrl.hash !== ""
) {
  console.error("VITE_BASE_API_URL must be an HTTPS origin without a path.");
  process.exit(1);
}
