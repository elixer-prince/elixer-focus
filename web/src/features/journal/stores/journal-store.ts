import type { DailyEntry, JournalNote } from "@/features/journal/types/journal";
import { getSessionsByDateRange } from "@/features/countdown-timer/stores/session-history-store";
import { getCurrentTimestamp } from "@/utils/date";
import { calculateFocusSessionStreak } from "@/utils/streak";
import {
  createPersistOptions,
  persist,
  simpleMigrate,
} from "@/stores/persist-config";
import {
  createIndexedDbStorage,
  type IndexedDbStorageIssue,
} from "@/stores/indexeddb-storage";
import toast from "react-hot-toast";
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";

type JournalState = {
  entries: DailyEntry[];
  notes: JournalNote[];
};

type JournalActions = {
  getEntryByDate: (date: string) => DailyEntry | undefined;
  saveEntry: (date: string, content: string) => DailyEntry;
  getNotesByDate: (date: string) => JournalNote[];
  createNote: (
    dailyEntryId: string,
    title: string,
    content: string,
    noteType: "quick" | "reflection",
    sessionId?: string | null,
    mood?: string | null,
    imageUrls?: string[],
    emoji?: string | null,
  ) => JournalNote;
  updateNote: (
    noteId: string,
    updates: {
      title?: string;
      content?: string;
      mood?: string | null;
      emoji?: string | null;
      imageUrls?: string[];
    },
  ) => void;
  deleteNote: (noteId: string) => void;
  getStreak: () => number;
};

type JournalStore = JournalState & JournalActions;

const reportedStorageIssues = new Set<IndexedDbStorageIssue>();
const journalStorage = createIndexedDbStorage<Partial<JournalStore>>({
  onIssue: (issue) => {
    if (reportedStorageIssues.has(issue)) return;
    reportedStorageIssues.add(issue);

    const message =
      issue === "fallback"
        ? "IndexedDB is unavailable. Journal data is using smaller browser storage."
        : issue === "load-failed"
          ? "Journal data could not be loaded from browser storage."
          : "Journal data could not be saved. Check available browser storage.";
    toast.error(message);
  },
});

export const useJournalStore = create<JournalStore>()(
  persist(
    immer((set, get) => ({
      entries: [],
      notes: [],

      getEntryByDate: (date) => {
        return get().entries.find((e) => e.date === date);
      },

      saveEntry: (date, content) => {
        const now = getCurrentTimestamp();
        const existing = get().entries.find((e) => e.date === date);

        if (existing) {
          set((state) => {
            const entry = state.entries.find((e) => e.date === date);
            if (entry) {
              entry.content = content;
              entry.updatedAt = now;
            }
          });
          return get().entries.find((e) => e.date === date)!;
        } else {
          const newEntry: DailyEntry = {
            id: crypto.randomUUID(),
            date,
            userId: null,
            content,
            createdAt: now,
            updatedAt: now,
          };
          set((state) => {
            state.entries.push(newEntry);
          });
          return newEntry;
        }
      },

      getNotesByDate: (date) => {
        const entry = get().entries.find((e) => e.date === date);
        if (!entry) return [];
        return get().notes.filter((n) => n.dailyEntryId === entry.id);
      },

      createNote: (
        dailyEntryId,
        title,
        content,
        noteType,
        sessionId = null,
        mood = null,
        imageUrls = [],
        emoji = null,
      ) => {
        if (noteType === "reflection" && sessionId) {
          const existing = get().notes.find(
            (note) =>
              note.noteType === "reflection" && note.sessionId === sessionId,
          );
          if (existing) return existing;
        }

        const now = getCurrentTimestamp();
        const newNote: JournalNote = {
          id: crypto.randomUUID(),
          dailyEntryId,
          userId: null,
          title,
          content,
          mood,
          emoji,
          imageUrls,
          sessionId,
          noteType,
          createdAt: now,
          updatedAt: now,
        };
        set((state) => {
          state.notes.push(newNote);
        });
        return newNote;
      },

      updateNote: (noteId, updates) => {
        set((state) => {
          const note = state.notes.find((n) => n.id === noteId);
          if (note) {
            if (updates.title !== undefined) note.title = updates.title;
            if (updates.content !== undefined) note.content = updates.content;
            if (updates.mood !== undefined) note.mood = updates.mood;
            if (updates.emoji !== undefined) note.emoji = updates.emoji;
            if (updates.imageUrls !== undefined)
              note.imageUrls = updates.imageUrls;
            note.updatedAt = getCurrentTimestamp();
          }
        });
      },

      deleteNote: (noteId) => {
        set((state) => {
          state.notes = state.notes.filter((n) => n.id !== noteId);
        });
      },

      getStreak: () => {
        const sessions = getSessionsByDateRange(0, Date.now());
        return calculateFocusSessionStreak(sessions);
      },
    })),
    {
      ...createPersistOptions<JournalStore>({
        name: "journal-storage",
        version: 1,
        migrate: simpleMigrate<JournalStore>,
        partialize: (state) => ({
          entries: state.entries,
          notes: state.notes,
        }),
      }),
      storage: journalStorage,
    },
  ),
);

/*-------------------------------------
| JOURNAL STORE EXPORTS
|--------------------------------------
|
*/

// STATES

export const useEntries = () => useJournalStore((state) => state.entries);

export const useNotes = () => useJournalStore((state) => state.notes);

// ACTIONS

export const useGetEntryByDate = () =>
  useJournalStore((state) => state.getEntryByDate);

export const useSaveEntry = () => useJournalStore((state) => state.saveEntry);

export const useGetNotesByDate = () =>
  useJournalStore((state) => state.getNotesByDate);

export const useCreateNote = () => useJournalStore((state) => state.createNote);

export const useUpdateNote = () => useJournalStore((state) => state.updateNote);

export const useDeleteNote = () => useJournalStore((state) => state.deleteNote);

export const useGetStreak = () => useJournalStore((state) => state.getStreak);

export const useJournalHasHydrated = () =>
  useSyncExternalStore(
    (onStoreChange) => useJournalStore.persist.onFinishHydration(onStoreChange),
    () => useJournalStore.persist.hasHydrated(),
    () => false,
  );
