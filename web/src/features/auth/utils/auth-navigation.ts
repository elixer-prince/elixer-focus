interface AuthLocationState {
  from?:
    | {
        pathname?: unknown;
        search?: unknown;
        hash?: unknown;
      }
    | string;
}

const isInternalPath = (path: unknown): path is string =>
  typeof path === "string" &&
  path.startsWith("/") &&
  !path.startsWith("//") &&
  !path.includes("\\");

export const getAuthReturnTo = (state: unknown): string => {
  const from = (state as AuthLocationState | null)?.from;
  if (typeof from === "string") return isInternalPath(from) ? from : "/";
  if (!from || !isInternalPath(from.pathname)) return "/";

  const search =
    typeof from.search === "string" && from.search.startsWith("?")
      ? from.search
      : "";
  const hash =
    typeof from.hash === "string" && from.hash.startsWith("#") ? from.hash : "";
  return `${from.pathname}${search}${hash}`;
};
