export const designPreviewModes = [
  { value: "sidebar", label: "Sidebar" },
  { value: "navbar", label: "Navbar" },
  { value: "player", label: "Player" },
  { value: "shell", label: "Composed shell" },
] as const;

export type DesignPreviewMode = (typeof designPreviewModes)[number]["value"];

export const getDesignPreviewMode = (search: string): DesignPreviewMode => {
  const requestedMode = new URLSearchParams(search).get("view");

  return (
    designPreviewModes.find(({ value }) => value === requestedMode)?.value ??
    "shell"
  );
};
