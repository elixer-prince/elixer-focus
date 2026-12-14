import { create } from "zustand";

export type BackgroundUploadDraft = {
  assetId: string;
  uploadAttemptId: string | null;
  file: File;
  title: string;
  createdAt: number;
  contentType: string;
  sizeBytes: number;
  validationError: string | null;
};

export type BackgroundUploadState = {
  draft: BackgroundUploadDraft | null;
  phase: "idle" | "uploading" | "verifying";
  progress: number;
  error: string | null;
  retryable: boolean;
  setDraft: (draft: BackgroundUploadDraft) => void;
  setUploadAttemptId: (uploadAttemptId: string | null) => void;
  setTitle: (title: string) => void;
  setValidationError: (message: string | null) => void;
  setProgress: (progress: number) => void;
  setPhase: (phase: BackgroundUploadState["phase"]) => void;
  setError: (message: string, retryable: boolean) => void;
  reset: () => void;
};

const initialState = {
  draft: null as BackgroundUploadDraft | null,
  phase: "idle" as const,
  progress: 0,
  error: null as string | null,
  retryable: false,
};

export const useBackgroundUploadStore = create<BackgroundUploadState>()(
  (set) => ({
    ...initialState,
    setDraft: (draft) =>
      set({ draft, phase: "idle", progress: 0, error: null, retryable: false }),
    setUploadAttemptId: (uploadAttemptId) =>
      set((state) =>
        state.draft ? { draft: { ...state.draft, uploadAttemptId } } : state,
      ),
    setTitle: (title) =>
      set((state) =>
        state.draft ? { draft: { ...state.draft, title } } : state,
      ),
    setValidationError: (message) =>
      set((state) =>
        state.draft
          ? {
              draft: { ...state.draft, validationError: message },
              error: message,
              retryable: false,
            }
          : state,
      ),
    setProgress: (progress) => set({ progress }),
    setPhase: (phase) =>
      set({
        phase,
        error: null,
        retryable: false,
        ...(phase === "uploading" ? { progress: 0 } : {}),
      }),
    setError: (message, retryable) =>
      set({ phase: "idle", error: message, retryable }),
    reset: () => set({ ...initialState }),
  }),
);
