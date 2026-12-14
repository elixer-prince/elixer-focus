import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { MemoryRouter } from "react-router";

import BackgroundLayer from "@/features/backgrounds/components/BackgroundLayer";
import CustomBackgroundsSection from "@/features/backgrounds/components/CustomBackgroundsSection";
import { getBackgroundReadUrl } from "@/features/backgrounds/services/background-api";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { useBackgroundUploadStore } from "@/features/backgrounds/stores/background-upload-store";
import { useSyncStore } from "@/features/sync/stores/sync-store";

const authState = vi.hoisted(() => ({ sessionStatus: "guest" }));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => authState,
}));

vi.mock("@/components/confirm/useConfirm", () => ({
  default: () => vi.fn().mockResolvedValue(true),
}));

vi.mock("@/features/backgrounds/services/background-api", () => ({
  getBackgroundReadUrl: vi.fn(),
}));

const renderSettings = () =>
  render(
    <MemoryRouter>
      <CustomBackgroundsSection />
    </MemoryRouter>,
  );

const BackgroundLayerCommitProbe = ({ onCommit }: { onCommit: () => void }) => {
  useLayoutEffect(() => onCommit());
  return null;
};

beforeEach(() => {
  localStorage.clear();
  document.body.classList.remove("custom-background-active");
  authState.sessionStatus = "guest";
  useBackgroundStore.getState().reset();
  useBackgroundUploadStore.getState().reset();
  useSyncStore.setState({ outbox: [], clockOffsetMs: 0, lastError: null });
  vi.clearAllMocks();
});

afterEach(() => {
  document.body.classList.remove("custom-background-active");
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("CustomBackgroundsSection", () => {
  it("keeps the existing theme choices available to guests and prompts them to sign in", () => {
    renderSettings();

    expect(
      screen.getByRole("heading", {
        name: "Save a background to your account",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/auth/login",
    );
    expect(screen.queryByLabelText("Choose a file")).not.toBeInTheDocument();
  });

  it("shows a loading state and withholds background actions until initial sync applies", () => {
    authState.sessionStatus = "authenticated";

    renderSettings();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading your saved backgrounds…",
    );
    expect(screen.queryByLabelText("Choose a file")).not.toBeInTheDocument();
  });

  it("shows an actionable empty collection after initial sync", () => {
    authState.sessionStatus = "authenticated";
    useBackgroundStore.setState({ backgroundSyncInitialized: true });

    renderSettings();

    expect(
      screen.getByRole("heading", { name: "Your collection is ready" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Choose a file")).toBeEnabled();
    expect(screen.getByText("0 of 10 saved")).toBeInTheDocument();
  });

  it("keeps preview temporary until the user applies the selection", () => {
    authState.sessionStatus = "authenticated";
    useBackgroundStore.setState({
      assets: [
        {
          id: "asset-preview",
          title: "Preview image",
          mediaType: "image",
          contentType: "image/png",
          sizeBytes: 1024,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      backgroundSyncInitialized: true,
    });

    renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));

    expect(useBackgroundStore.getState().previewBackgroundId).toBe(
      "asset-preview",
    );
    expect(useBackgroundStore.getState().activeBackgroundId).toBeNull();
    expect(screen.getByText(/Previewing across your app/)).toHaveTextContent(
      "This has not changed your saved choice.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(useBackgroundStore.getState().activeBackgroundId).toBe(
      "asset-preview",
    );
    expect(useBackgroundStore.getState().previewBackgroundId).toBeNull();
  });
});

describe("BackgroundLayer", () => {
  it("requests only the active image and reveals it after the browser loads it", async () => {
    authState.sessionStatus = "authenticated";
    const active = {
      id: "asset-active",
      title: "Active image",
      mediaType: "image" as const,
      contentType: "image/png",
      sizeBytes: 1024,
      createdAt: 1,
      updatedAt: 1,
    };
    useBackgroundStore.setState({
      assets: [
        active,
        { ...active, id: "asset-unused", title: "Unused image" },
      ],
      activeBackgroundId: active.id,
      backgroundSyncInitialized: true,
    });
    vi.mocked(getBackgroundReadUrl).mockResolvedValue({
      url: "https://private.example/active",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    const { container } = render(<BackgroundLayer />);

    await waitFor(() => {
      expect(getBackgroundReadUrl).toHaveBeenCalledTimes(1);
      expect(getBackgroundReadUrl).toHaveBeenCalledWith(active.id);
    });
    const image = container.querySelector("img");
    expect(image).toHaveAttribute("src", "https://private.example/active");

    fireEvent.load(image!);

    await waitFor(() => {
      expect(document.body).toHaveClass("custom-background-active");
    });
  });

  it("hides a loaded private background in the first signed out render", async () => {
    authState.sessionStatus = "authenticated";
    useBackgroundStore.setState({
      assets: [
        {
          id: "asset-active",
          title: "Active image",
          mediaType: "image",
          contentType: "image/png",
          sizeBytes: 1024,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      activeBackgroundId: "asset-active",
      backgroundSyncInitialized: true,
    });
    vi.mocked(getBackgroundReadUrl).mockResolvedValue({
      url: "https://private.example/active",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    let privateImagePresentAtSignedOutCommit = false;
    let backgroundClassPresentAtSignedOutCommit = false;
    const renderLayer = () => (
      <>
        <BackgroundLayer />
        <BackgroundLayerCommitProbe
          onCommit={() => {
            if (authState.sessionStatus === "guest") {
              privateImagePresentAtSignedOutCommit =
                document.querySelector(
                  'img[src="https://private.example/active"]',
                ) !== null;
              backgroundClassPresentAtSignedOutCommit =
                document.body.classList.contains("custom-background-active");
            }
          }}
        />
      </>
    );
    const { container, rerender } = render(renderLayer());
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    fireEvent.load(container.querySelector("img")!);
    await waitFor(() => {
      expect(document.body).toHaveClass("custom-background-active");
    });

    authState.sessionStatus = "guest";
    rerender(renderLayer());

    expect(privateImagePresentAtSignedOutCommit).toBe(false);
    expect(backgroundClassPresentAtSignedOutCommit).toBe(false);
  });

  it("falls back to the built in theme and reports a decode error", async () => {
    authState.sessionStatus = "authenticated";
    useBackgroundStore.setState({
      assets: [
        {
          id: "asset-broken",
          title: "Broken image",
          mediaType: "image",
          contentType: "image/png",
          sizeBytes: 1024,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      activeBackgroundId: "asset-broken",
      backgroundSyncInitialized: true,
    });
    vi.mocked(getBackgroundReadUrl).mockResolvedValue({
      url: "https://private.example/broken",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    const { container } = render(<BackgroundLayer />);
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    const image = container.querySelector("img");
    fireEvent.error(image!);

    await waitFor(() => {
      expect(document.body).not.toHaveClass("custom-background-active");
      expect(useBackgroundStore.getState().assetError).toContain(
        "could not be decoded",
      );
    });
  });

  it("plays supported videos muted, loops them, and pauses while the tab is hidden", async () => {
    authState.sessionStatus = "authenticated";
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, "pause")
      .mockImplementation(() => {});
    useBackgroundStore.setState({
      assets: [
        {
          id: "asset-video",
          title: "Loop",
          mediaType: "video",
          contentType: "video/mp4",
          sizeBytes: 2048,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      activeBackgroundId: "asset-video",
      backgroundSyncInitialized: true,
    });
    vi.mocked(getBackgroundReadUrl).mockResolvedValue({
      url: "https://private.example/video",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    const { container } = render(<BackgroundLayer />);
    await waitFor(() =>
      expect(container.querySelector("video")).not.toBeNull(),
    );
    const video = container.querySelector("video")!;

    expect(video).toHaveProperty("muted", true);
    expect(video).toHaveProperty("loop", true);
    expect(video).toHaveProperty("playsInline", true);
    expect(play).toHaveBeenCalled();

    fireEvent.loadedData(video);
    await waitFor(() =>
      expect(document.body).toHaveClass("custom-background-active"),
    );

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    fireEvent(document, new Event("visibilitychange"));
    await waitFor(() => expect(pause).toHaveBeenCalled());
  });

  it("shows a static first frame when reduced motion is enabled", async () => {
    authState.sessionStatus = "authenticated";
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, "pause")
      .mockImplementation(() => {});
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);
    useBackgroundStore.setState({
      assets: [
        {
          id: "asset-video-reduced",
          title: "Still frame",
          mediaType: "video",
          contentType: "video/webm",
          sizeBytes: 2048,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      activeBackgroundId: "asset-video-reduced",
      backgroundSyncInitialized: true,
    });
    vi.mocked(getBackgroundReadUrl).mockResolvedValue({
      url: "https://private.example/video",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    const { container } = render(<BackgroundLayer />);
    await waitFor(() =>
      expect(container.querySelector("video")).not.toBeNull(),
    );
    const video = container.querySelector("video")!;

    expect(video).toHaveProperty("autoplay", false);
    expect(play).not.toHaveBeenCalled();
    expect(pause).toHaveBeenCalled();
    fireEvent.loadedData(video);
    await waitFor(() =>
      expect(document.body).toHaveClass("custom-background-active"),
    );
  });

  it("keeps the saved video choice when the device cannot decode it", async () => {
    authState.sessionStatus = "authenticated";
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    useBackgroundStore.setState({
      assets: [
        {
          id: "asset-unplayable",
          title: "Unsupported video",
          mediaType: "video",
          contentType: "video/webm",
          sizeBytes: 2048,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      activeBackgroundId: "asset-unplayable",
      backgroundSyncInitialized: true,
    });
    vi.mocked(getBackgroundReadUrl).mockResolvedValue({
      url: "https://private.example/unplayable",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    const { container } = render(<BackgroundLayer />);
    await waitFor(() =>
      expect(container.querySelector("video")).not.toBeNull(),
    );
    fireEvent.error(container.querySelector("video")!);

    await waitFor(() => {
      expect(document.body).not.toHaveClass("custom-background-active");
      expect(useBackgroundStore.getState().assetError).toContain(
        "could not be decoded",
      );
    });
    expect(useBackgroundStore.getState().activeBackgroundId).toBe(
      "asset-unplayable",
    );
  });
});
