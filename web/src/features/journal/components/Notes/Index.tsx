import {
  useCreateNote,
  useDeleteNote,
  useEntries,
  useNotes,
  useUpdateNote,
} from "@/features/journal/stores/journal-store";
import { useSessions } from "@/features/countdown-timer/stores/session-history-store";
import type { JournalNote } from "@/features/journal/types/journal";
import type { CountdownSession } from "@/features/countdown-timer/types/session";
import { Badge, Button, Input } from "@/components/ui";
import { format } from "date-fns";
import { useRef, useState, useEffect } from "react";
import { MdClose, MdEdit } from "react-icons/md";

type NotesSectionProps = {
  selectedDate: Date;
};

type NoteFilter = "all" | "quick" | CountdownSession;

const noteFilters: { value: NoteFilter; label: string }[] = [
  { value: "all", label: "All notes" },
  { value: "quick", label: "Quick notes" },
  { value: "Focus", label: "Focus reflections" },
  { value: "Short Break", label: "Short break reflections" },
  { value: "Long Break", label: "Long break reflections" },
];

const NotesSection = ({ selectedDate }: NotesSectionProps) => {
  const entries = useEntries();
  const allNotes = useNotes();
  const sessions = useSessions();
  const sessionTypeById = new Map(
    sessions.map((session) => [session.id, session.sessionType]),
  );
  const createNote = useCreateNote();
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();
  const [noteFilter, setNoteFilter] = useState<NoteFilter>("all");
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editEmoji, setEditEmoji] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiPickerFor, setEmojiPickerFor] = useState<"edit" | "new" | null>(
    null,
  );
  const [editImageUrls, setEditImageUrls] = useState<string[]>([]);
  const [newImageUrls, setNewImageUrls] = useState<string[]>([]);
  const editImageInputRef = useRef<HTMLInputElement>(null);
  const newImageInputRef = useRef<HTMLInputElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);

  const EMOJI_OPTIONS = [
    "✨",
    "🌟",
    "💫",
    "🌈",
    "🌿",
    "🎉",
    "💡",
    "🎨",
    "📚",
    "☕",
    "🌙",
    "🚀",
    "😊",
    "😄",
    "😍",
    "🤔",
    "😎",
    "🥳",
    "👍",
    "👏",
    "🙏",
    "💪",
    "🔥",
    "💯",
    "🌱",
    "🌻",
    "🍀",
    "⭐",
    "💎",
    "🎁",
  ];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(event.target as Node)
      ) {
        setShowEmojiPicker(false);
        setEmojiPickerFor(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const openEmojiPicker = (target: "edit" | "new") => {
    setEmojiPickerFor(target);
    setShowEmojiPicker(true);
  };

  const selectEmoji = (emoji: string) => {
    if (emojiPickerFor === "edit") {
      setEditEmoji(emoji);
    }
    setShowEmojiPicker(false);
    setEmojiPickerFor(null);
  };

  const dateStr = format(selectedDate, "yyyy-MM-dd");
  const entry = entries.find((e) => e.date === dateStr);

  // Get notes for this day
  const notes = entry
    ? allNotes
        .filter((n: JournalNote) => n.dailyEntryId === entry.id)
        .sort((a, b) => b.createdAt - a.createdAt)
    : [];
  const filteredNotes =
    noteFilter === "all"
      ? notes
      : noteFilter === "quick"
        ? notes.filter((note) => note.noteType === "quick")
        : notes.filter(
            (note) =>
              note.noteType === "reflection" &&
              sessionTypeById.get(note.sessionId ?? "") === noteFilter,
          );

  const noteCounts = {
    all: notes.length,
    quick: notes.filter((n) => n.noteType === "quick").length,
    Focus: notes.filter(
      (n) =>
        n.noteType === "reflection" &&
        sessionTypeById.get(n.sessionId ?? "") === "Focus",
    ).length,
    "Short Break": notes.filter(
      (n) =>
        n.noteType === "reflection" &&
        sessionTypeById.get(n.sessionId ?? "") === "Short Break",
    ).length,
    "Long Break": notes.filter(
      (n) =>
        n.noteType === "reflection" &&
        sessionTypeById.get(n.sessionId ?? "") === "Long Break",
    ).length,
  };

  const handleCreateNote = () => {
    if (!entry || !newTitle.trim()) return;
    createNote(
      entry.id,
      newTitle.trim(),
      newContent.trim(),
      "quick",
      null,
      null,
      newImageUrls,
    );
    setNewTitle("");
    setNewContent("");
    setNewImageUrls([]);
    setIsCreating(false);
  };

  const handleStartEdit = (note: JournalNote) => {
    setEditingNoteId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
    setEditEmoji(note.emoji ?? null);
    setEditImageUrls(note.imageUrls ?? []);
  };

  const handleSaveEdit = (noteId: string) => {
    if (editTitle.trim()) {
      updateNote(noteId, {
        title: editTitle.trim(),
        content: editContent.trim(),
        emoji: editEmoji,
        imageUrls: editImageUrls,
      });
    }
    setEditingNoteId(null);
    setEditEmoji(null);
  };

  const handleDeleteNote = (noteId: string) => {
    deleteNote(noteId);
  };

  const handleEditImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const maxSizeInBytes = 2 * 1024 * 1024;
      if (file.size > maxSizeInBytes) continue;
      const reader = new FileReader();
      reader.onload = () => {
        setEditImageUrls((prev) => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  };

  const handleRemoveEditImage = (index: number) => {
    setEditImageUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleNewImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const maxSizeInBytes = 2 * 1024 * 1024;
      if (file.size > maxSizeInBytes) continue;
      const reader = new FileReader();
      reader.onload = () => {
        setNewImageUrls((prev) => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  };

  const handleRemoveNewImage = (index: number) => {
    setNewImageUrls((prev) => prev.filter((_, i) => i !== index));
  };

  if (!entry) return null;

  return (
    <div className="notes-section mt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base-content text-lg font-semibold">
          Notes ({filteredNotes.length})
        </h3>
        {!isCreating && (
          <Button size="sm" color="ghost" onClick={() => setIsCreating(true)}>
            + Add Note
          </Button>
        )}
      </div>

      <div
        role="group"
        aria-label="Filter notes by type"
        className="mb-3 flex flex-wrap gap-2"
      >
        {noteFilters.map(({ value, label }) => (
          <Button
            key={value}
            size="sm"
            color={noteFilter === value ? "primary" : "ghost"}
            className="min-h-11"
            aria-pressed={noteFilter === value}
            onClick={() => setNoteFilter(value)}
          >
            {label}
            <span className="ml-2 text-xs opacity-70">
              ({noteCounts[value]})
            </span>
          </Button>
        ))}
      </div>

      {/* Create Note Form */}
      {isCreating && (
        <div className="border-base-300 bg-base-200/30 mb-4 rounded-lg border p-4">
          <Input
            inputSize="sm"
            placeholder="Note title..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="mb-2"
            autoFocus
          />
          <textarea
            className="textarea textarea-bordered textarea-primary mb-2 w-full"
            placeholder="Write your note..."
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            rows={3}
          />
          {newImageUrls.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {newImageUrls.map((imageUrl, index) => (
                <div key={index} className="relative">
                  <img
                    src={imageUrl}
                    alt="Attached note image"
                    className="border-base-300 max-h-24 max-w-24 rounded-lg border object-cover"
                  />
                  <Button
                    size="xs"
                    color="ghost"
                    onClick={() => handleRemoveNewImage(index)}
                    aria-label={`Remove image ${index + 1}`}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
          <div className="mb-4 flex items-center gap-2">
            <label className="cursor-pointer" htmlFor="new-image-input">
              <Button
                size="xs"
                color="outline"
                type="button"
                onClick={() => {
                  newImageInputRef.current?.click();
                }}
              >
                Attach image
              </Button>
            </label>
            <input
              ref={newImageInputRef}
              id="new-image-input"
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleNewImageSelect}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              size="xs"
              color="ghost"
              onClick={() => setIsCreating(false)}
            >
              Cancel
            </Button>
            <Button
              size="xs"
              onClick={handleCreateNote}
              disabled={!newTitle.trim()}
            >
              Save Note
            </Button>
          </div>
        </div>
      )}

      {/* Notes List */}
      {filteredNotes.length === 0 && !isCreating && (
        <p className="text-base-content/40 py-4 text-center text-sm italic">
          {notes.length === 0
            ? 'No notes yet. Click "Add Note" to create one.'
            : noteFilter === "quick"
              ? "No quick notes for this day."
              : `No ${noteFilter.toLowerCase()} reflection notes for this day.`}
        </p>
      )}

      <div className="space-y-3">
        {filteredNotes.map((note: JournalNote) => (
          <div
            key={note.id}
            className="border-base-300 bg-base-200/20 rounded-lg border p-4 transition-colors duration-500"
          >
            {editingNoteId === note.id ? (
              <div>
                <Input
                  inputSize="sm"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mb-2"
                />
                <textarea
                  className="textarea textarea-bordered textarea-primary mb-2 w-full"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={3}
                />
                <div className="relative mb-3" ref={emojiPickerRef}>
                  <button
                    type="button"
                    aria-label={`Select emoji ${editEmoji ? `current: ${editEmoji}` : "none"}`}
                    onClick={() => openEmojiPicker("edit")}
                    className="border-base-300 bg-base-100 hover:bg-base-200 flex h-10 w-10 items-center justify-center rounded-lg border transition-colors"
                  >
                    {editEmoji ? (
                      <span className="text-xl">{editEmoji}</span>
                    ) : (
                      <span className="text-base-content/40 text-sm">😊</span>
                    )}
                  </button>
                  {showEmojiPicker && emojiPickerFor === "edit" && (
                    <div className="bg-base-100 border-base-300 absolute bottom-full left-0 z-50 mb-2 w-64 rounded-lg border p-2 shadow-lg">
                      <div className="grid max-h-48 grid-cols-7 gap-1 overflow-y-auto">
                        {EMOJI_OPTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            aria-label={`Emoji ${emoji}`}
                            onClick={() => selectEmoji(emoji)}
                            className={`flex h-10 w-10 items-center justify-center rounded text-xl transition ${
                              editEmoji === emoji
                                ? "bg-primary/20"
                                : "hover:bg-base-200"
                            }`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                {(editImageUrls ?? []).length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {(editImageUrls ?? []).map((imageUrl, index) => (
                      <div key={index} className="relative">
                        <img
                          src={imageUrl}
                          alt="Attached note image"
                          className="border-base-300 max-h-24 max-w-24 rounded-lg border object-cover"
                        />
                        <Button
                          size="xs"
                          color="ghost"
                          onClick={() => handleRemoveEditImage(index)}
                          aria-label={`Remove image ${index + 1}`}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mb-4 flex items-center gap-2">
                  <label className="cursor-pointer" htmlFor="edit-image-input">
                    <Button
                      size="xs"
                      color="outline"
                      type="button"
                      onClick={() => {
                        editImageInputRef.current?.click();
                      }}
                    >
                      Attach image
                    </Button>
                  </label>
                  <input
                    ref={editImageInputRef}
                    id="edit-image-input"
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleEditImageSelect}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    size="xs"
                    color="ghost"
                    onClick={() => setEditingNoteId(null)}
                  >
                    Cancel
                  </Button>
                  <Button size="xs" onClick={() => handleSaveEdit(note.id)}>
                    Save
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-2 flex items-start justify-between">
                  <div className="flex-1">
                    <h4 className="text-base-content font-medium">
                      {note.mood && <span className="mr-2">{note.mood}</span>}
                      {note.emoji && (
                        <span className="mr-2 text-xl">{note.emoji}</span>
                      )}
                      {note.title}
                    </h4>
                    <div className="mt-1 flex items-center gap-2">
                      <Badge
                        color={
                          note.noteType === "reflection"
                            ? "accent"
                            : "secondary"
                        }
                        size="sm"
                      >
                        {note.noteType}
                      </Badge>
                      <span className="text-base-content/40 text-xs">
                        {format(new Date(note.createdAt), "h:mm a")}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="xs"
                      color="ghost"
                      onClick={() => handleStartEdit(note)}
                      aria-label="Edit note"
                    >
                      <MdEdit size={14} />
                    </Button>
                    <Button
                      size="xs"
                      color="ghost"
                      onClick={() => handleDeleteNote(note.id)}
                      aria-label="Delete note"
                    >
                      <MdClose size={14} />
                    </Button>
                  </div>
                </div>
                {note.content && (
                  <p className="text-base-content/70 text-sm whitespace-pre-wrap">
                    {note.content}
                  </p>
                )}
                {(note.imageUrls ?? []).length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {(note.imageUrls ?? []).map((imageUrl, index) => (
                      <img
                        key={index}
                        src={imageUrl}
                        alt="Attached note image"
                        className="border-base-300 max-h-24 max-w-24 rounded-lg border object-cover"
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default NotesSection;
