import type { CompletedSession } from "@/features/countdown-timer/types/completed-session";
import {
  useReflectionDraft,
  useTrackedIntervals,
} from "@/features/countdown-timer/stores/session-history-store";
import { useTimerMode } from "@/features/countdown-timer/stores/session-store";
import { getSessionTypeLabel } from "@/features/countdown-timer/utils/session-label";
import {
  broadcastReflectionDraft,
  requestReflectionResolution,
} from "@/features/countdown-timer/services/timer-coordinator";
import { Button } from "@/components/ui";
import { formatElapsedTime } from "@/utils/formatting";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { MdClose } from "react-icons/md";

type SessionReflectionProps = {
  session: CompletedSession | null;
  isOpen: boolean;
  onClose: () => void;
};

const SessionReflection = ({
  session,
  isOpen,
  onClose,
}: SessionReflectionProps) => {
  const reflection = useReflectionDraft();
  const trackedIntervals = useTrackedIntervals();
  const timerMode = useTimerMode();
  const [localReflection, setLocalReflection] = useState(reflection);
  const [localMood, setLocalMood] = useState<string | null>(null);
  const [localEmoji, setLocalEmoji] = useState<string | null>(null);
  const [localImages, setLocalImages] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const imageInputRef = useRef<HTMLInputElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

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
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const overrunInterval = trackedIntervals.find(
    (interval) =>
      interval.kind === "overrun" && interval.sessionId === session?.id,
  );
  const idleAfterCompletion = trackedIntervals.find(
    (interval) =>
      interval.kind === "idle" &&
      interval.endedAt === null &&
      session !== null &&
      interval.startedAt >= session.completedAt,
  );
  const elapsedInterval = overrunInterval ?? idleAfterCompletion;

  useEffect(() => {
    setLocalReflection(reflection);
  }, [reflection, session?.id]);

  useEffect(() => {
    setLocalMood(null);
    setLocalEmoji(null);
    setLocalImages([]);
  }, [session?.id]);

  useEffect(() => {
    if (!isOpen || !elapsedInterval || elapsedInterval.endedAt !== null) return;
    const intervalId = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(intervalId);
  }, [isOpen, elapsedInterval]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const maxSizeInBytes = 2 * 1024 * 1024;
      if (file.size > maxSizeInBytes) {
        toast.error("Image must be smaller than 2 megabytes.");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setLocalImages((prev) => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  };

  const handleRemoveImage = (index: number) => {
    setLocalImages((prev) => prev.filter((_, i) => i !== index));
  };

  if (!isOpen || !session) return null;

  const handleSave = () => {
    if (localReflection.trim() || localImages.length > 0) {
      requestReflectionResolution(
        session.id,
        localReflection,
        true,
        localMood,
        localImages,
        localEmoji,
      );
      toast.success("Reflection saved to journal");
    } else {
      requestReflectionResolution(
        session.id,
        "",
        false,
        localMood,
        [],
        localEmoji,
      );
    }
    onClose();
  };

  const handleSkip = () => {
    requestReflectionResolution(
      session.id,
      localReflection,
      false,
      localMood,
      localImages,
      localEmoji,
    );
    onClose();
  };

  return (
    <dialog
      id="session-reflection-modal"
      className="modal modal-open"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleSkip();
      }}
    >
      <div className="modal-box max-w-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base-content text-lg font-bold">
            Session Reflection
          </h2>
          <Button
            size="xs"
            color="ghost"
            aria-label="Close session reflection"
            onClick={handleSkip}
          >
            <MdClose size={18} />
          </Button>
        </div>

        <div className="bg-primary/10 mb-4 rounded-lg p-3">
          <p className="text-base-content/70 text-sm">
            You just completed a{" "}
            <span className="text-primary font-semibold">
              {getSessionTypeLabel(session.sessionType, timerMode)}
            </span>{" "}
            session.
          </p>
        </div>

        {elapsedInterval && (
          <div className="bg-base-200 mb-4 rounded-lg p-3" role="status">
            <p className="text-base-content/60 text-sm">
              {overrunInterval
                ? `Overrun for ${getSessionTypeLabel(session.sessionType, timerMode)}`
                : "Time since session end"}
            </p>
            {!overrunInterval && (
              <p className="text-base-content/60 text-sm">
                This time is counted as idle.
              </p>
            )}
            <p className="text-primary text-xl font-semibold">
              {formatElapsedTime(
                Math.max(
                  0,
                  Math.floor(
                    ((elapsedInterval.endedAt ?? now) -
                      elapsedInterval.startedAt) /
                      1_000,
                  ),
                ),
              )}
            </p>
          </div>
        )}

        <div className="mb-3 flex flex-wrap gap-2">
          {["😊", "😐", "😔", "😤", "😴", "🎯", "🔥", "✨"].map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Mood ${emoji}`}
              onClick={() => setLocalMood(emoji)}
              className={`rounded-lg p-2 text-xl transition ${
                localMood === emoji ? "bg-primary/20" : "hover:bg-base-200"
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className="relative mb-3" ref={emojiPickerRef}>
          <button
            type="button"
            aria-label={`Select emoji ${localEmoji ? `current: ${localEmoji}` : "none"}`}
            onClick={() => setShowEmojiPicker(true)}
            className="border-base-300 bg-base-100 hover:bg-base-200 flex h-10 w-10 items-center justify-center rounded-lg border transition-colors"
          >
            {localEmoji ? (
              <span className="text-xl">{localEmoji}</span>
            ) : (
              <span className="text-base-content/40 text-sm">😊</span>
            )}
          </button>
          {showEmojiPicker && (
            <div className="bg-base-100 border-base-300 absolute bottom-full left-0 z-50 mb-2 w-64 rounded-lg border p-2 shadow-lg">
              <div className="grid max-h-48 grid-cols-7 gap-1 overflow-y-auto">
                {EMOJI_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Emoji ${emoji}`}
                    onClick={() => {
                      setLocalEmoji(emoji);
                      setShowEmojiPicker(false);
                    }}
                    className={`flex h-10 w-10 items-center justify-center rounded text-xl transition ${
                      localEmoji === emoji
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

        <textarea
          className="textarea textarea-bordered textarea-primary mb-4 w-full"
          aria-label="Session reflection"
          placeholder="What did you accomplish? How do you feel?"
          value={localReflection}
          onChange={(e) => {
            setLocalReflection(e.target.value);
            broadcastReflectionDraft(e.target.value);
          }}
          rows={4}
          autoFocus
        />

        {localImages.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {localImages.map((imageUrl, index) => (
              <div key={index} className="relative">
                <img
                  src={imageUrl}
                  alt="Attached image"
                  className="border-base-300 max-h-24 max-w-24 rounded-lg border object-cover"
                />
                <Button
                  size="xs"
                  color="ghost"
                  onClick={() => handleRemoveImage(index)}
                  aria-label={`Remove image ${index + 1}`}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="mb-4 flex items-center gap-2">
          <label className="cursor-pointer" htmlFor="reflection-image-input">
            <Button
              size="xs"
              color="outline"
              type="button"
              onClick={() => {
                imageInputRef.current?.click();
              }}
            >
              Attach image
            </Button>
          </label>
          <input
            ref={imageInputRef}
            id="reflection-image-input"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleImageSelect}
          />
        </div>

        <div className="modal-action">
          <Button size="sm" color="ghost" onClick={handleSkip}>
            Skip
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!localReflection.trim() && localImages.length === 0}
          >
            Save Reflection
          </Button>
        </div>
      </div>
    </dialog>
  );
};

export default SessionReflection;
