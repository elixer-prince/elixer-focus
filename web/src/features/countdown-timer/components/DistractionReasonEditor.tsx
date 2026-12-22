import { Button } from "@/components/ui";
import { dispatchTimerCommandWithResult } from "@/features/countdown-timer/services/timer-coordinator";
import {
  DISTRACTION_REASONS,
  type DistractionLog,
  type DistractionReasonCode,
} from "@/features/countdown-timer/types/distraction-log";
import { useErrorToast } from "@/hooks/useErrorToast";
import { useEffect, useId, useMemo, useState } from "react";

type SavedDistractionReasonProps = {
  log: DistractionLog;
  logs: DistractionLog[];
  onRemoved?: () => void;
};

const SavedDistractionReason = ({
  log,
  logs,
  onRemoved,
}: SavedDistractionReasonProps) => {
  const id = useId();
  const { showError } = useErrorToast();
  const [reasonCode, setReasonCode] = useState(log.reasonCode);
  const [note, setNote] = useState(log.note ?? "");
  const [saving, setSaving] = useState(false);
  const availableReasons = useMemo(() => {
    const usedCodes = new Set(
      logs
        .filter((entry) => entry.id !== log.id)
        .map((entry) => entry.reasonCode),
    );
    return DISTRACTION_REASONS.filter((reason) => !usedCodes.has(reason.code));
  }, [log.id, logs]);
  const noteError = note.length > 500;
  const isDirty = reasonCode !== log.reasonCode || note !== (log.note ?? "");

  useEffect(() => {
    setReasonCode(log.reasonCode);
    setNote(log.note ?? "");
  }, [log.note, log.reasonCode, log.updatedAt]);

  const handleSave = async () => {
    if (noteError) return;
    setSaving(true);
    try {
      await dispatchTimerCommandWithResult({
        type: "edit-distraction-log",
        logId: log.id,
        changes: { reasonCode, note },
      });
    } catch (error) {
      showError(error, { title: "Could not save distraction reason" });
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    try {
      await dispatchTimerCommandWithResult({
        type: "remove-distraction-log",
        logId: log.id,
      });
      onRemoved?.();
    } catch (error) {
      showError(error, { title: "Could not remove distraction reason" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="border-base-300 rounded-box space-y-3 border p-4">
      <label className="label" htmlFor={`${id}-reason`}>
        <span className="label-text">Reason</span>
      </label>
      <select
        id={`${id}-reason`}
        className="select select-bordered bg-base-100 text-base-content focus:outline-primary w-full focus:outline focus:outline-2"
        value={reasonCode}
        onChange={(event) =>
          setReasonCode(event.target.value as DistractionReasonCode)
        }
      >
        {availableReasons.map((reason) => (
          <option key={reason.code} value={reason.code}>
            {reason.label}
          </option>
        ))}
      </select>

      <label className="label" htmlFor={`${id}-note`}>
        <span className="label-text">Optional note</span>
      </label>
      <textarea
        id={`${id}-note`}
        className="textarea textarea-bordered bg-base-100 text-base-content focus:outline-primary min-h-20 w-full focus:outline focus:outline-2"
        value={note}
        maxLength={500}
        aria-invalid={noteError}
        aria-describedby={`${id}-note-help`}
        onChange={(event) => setNote(event.target.value)}
      />
      <p
        id={`${id}-note-help`}
        className={`text-sm ${noteError ? "text-error" : "text-base-content/70"}`}
      >
        {noteError
          ? "Notes must be 500 characters or fewer."
          : `${note.length} of 500 characters`}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="min-h-11"
          onClick={handleSave}
          disabled={!isDirty || noteError || saving}
          loading={saving}
        >
          Save Changes
        </Button>
        <Button
          size="sm"
          color="ghost"
          className="min-h-11"
          onClick={handleRemove}
          disabled={saving}
        >
          Remove
        </Button>
      </div>
    </li>
  );
};

type DistractionReasonEditorProps = {
  intervalId: string;
  logs: DistractionLog[];
  onSaved?: () => void;
  onRemoved?: () => void;
};

const DistractionReasonEditor = ({
  intervalId,
  logs,
  onSaved,
  onRemoved,
}: DistractionReasonEditorProps) => {
  const id = useId();
  const { showError } = useErrorToast();
  const [selectedReasons, setSelectedReasons] = useState<
    DistractionReasonCode[]
  >([]);
  const [notes, setNotes] = useState<
    Partial<Record<DistractionReasonCode, string>>
  >({});
  const [saving, setSaving] = useState(false);
  const availableReasons = useMemo(() => {
    const usedCodes = new Set(logs.map((log) => log.reasonCode));
    return DISTRACTION_REASONS.filter((reason) => !usedCodes.has(reason.code));
  }, [logs]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedReasons.length === 0 || saving) return;
    setSaving(true);
    try {
      await dispatchTimerCommandWithResult({
        type: "save-distraction-logs",
        intervalId,
        reasons: selectedReasons.map((reasonCode) => ({
          reasonCode,
          note: notes[reasonCode],
        })),
      });
      setSelectedReasons([]);
      setNotes({});
      onSaved?.();
    } catch (error) {
      showError(error, { title: "Could not save distraction reasons" });
    } finally {
      setSaving(false);
    }
  };

  const toggleReason = (reasonCode: DistractionReasonCode) => {
    setSelectedReasons((current) =>
      current.includes(reasonCode)
        ? current.filter((value) => value !== reasonCode)
        : [...current, reasonCode],
    );
  };

  return (
    <div className="space-y-5">
      {logs.length > 0 && (
        <section aria-label="Saved distraction reasons" className="space-y-3">
          <h4 className="text-base-content font-semibold">Saved Reasons</h4>
          <ul className="space-y-3">
            {logs.map((log) => (
              <SavedDistractionReason
                key={log.id}
                log={log}
                logs={logs}
                onRemoved={onRemoved}
              />
            ))}
          </ul>
        </section>
      )}

      <form
        aria-label="Add distraction reasons"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <fieldset className="space-y-3">
          <legend className="text-base-content font-semibold">
            Add Reasons
          </legend>
          {availableReasons.length === 0 ? (
            <p className="text-base-content/70 text-sm">
              All preset reasons are saved for this interval. You can edit or
              remove them above.
            </p>
          ) : (
            availableReasons.map((reason) => {
              const isSelected = selectedReasons.includes(reason.code);
              const noteId = `${id}-${reason.code}-note`;
              const noteHelpId = `${noteId}-help`;
              const note = notes[reason.code] ?? "";

              return (
                <div key={reason.code} className="space-y-2">
                  <label className="rounded-box hover:bg-base-200/50 focus-within:outline-primary flex min-h-11 cursor-pointer items-center gap-3 px-2 py-1 focus-within:outline focus-within:outline-2">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-primary"
                      checked={isSelected}
                      onChange={() => toggleReason(reason.code)}
                    />
                    <span className="text-base-content">{reason.label}</span>
                  </label>
                  {isSelected && (
                    <div className="pl-9">
                      <label className="label" htmlFor={noteId}>
                        <span className="label-text">
                          Optional note for {reason.label}
                        </span>
                      </label>
                      <textarea
                        id={noteId}
                        className="textarea textarea-bordered bg-base-100 text-base-content focus:outline-primary min-h-20 w-full focus:outline focus:outline-2"
                        value={note}
                        maxLength={500}
                        aria-describedby={noteHelpId}
                        onChange={(event) =>
                          setNotes((current) => ({
                            ...current,
                            [reason.code]: event.target.value,
                          }))
                        }
                      />
                      <p
                        id={noteHelpId}
                        className="text-base-content/70 text-sm"
                      >
                        Optional, up to 500 characters. {note.length} of 500.
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </fieldset>

        {availableReasons.length > 0 && (
          <Button
            type="submit"
            size="sm"
            className="min-h-11"
            disabled={selectedReasons.length === 0 || saving}
            loading={saving}
          >
            Save Selected Reasons
          </Button>
        )}
      </form>
    </div>
  );
};

export default DistractionReasonEditor;
