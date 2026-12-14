import { useBackgroundUploadStore } from "@/features/backgrounds/stores/background-upload-store";

describe("background upload store", () => {
  beforeEach(() => {
    useBackgroundUploadStore.getState().reset();
  });

  it("resets progress when retrying an upload", () => {
    const store = useBackgroundUploadStore.getState();
    store.setProgress(100);
    store.setError("The upload link expired.", true);

    useBackgroundUploadStore.getState().setPhase("uploading");

    expect(useBackgroundUploadStore.getState().progress).toBe(0);
    expect(useBackgroundUploadStore.getState().error).toBeNull();
  });
});
