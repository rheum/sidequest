import { useEffect, useState, type FormEvent } from "react";
import type { SidequestTask, TaskInput } from "../domain/types";
import { Modal } from "./Modal";
import styles from "./TaskForm.module.css";

interface TaskFormProps {
  task?: SidequestTask;
  busy: boolean;
  onSubmit: (input: TaskInput) => Promise<boolean>;
  onClose: () => void;
}

export function TaskForm({ task, busy, onSubmit, onClose }: TaskFormProps) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [validation, setValidation] = useState<string | null>(null);

  useEffect(() => {
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
  }, [task]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setValidation("Bitte gib deiner Aufgabe einen Titel.");
      return;
    }
    setValidation(null);
    if (await onSubmit({ title, description })) onClose();
  };

  return (
    <Modal title={task ? "Aufgabe bearbeiten" : "Neue Aufgabe"} onClose={onClose}>
      <form onSubmit={submit} className={styles.form}>
        <label>
          <span>Titel</span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Was schiebst du schon zu lange auf?"
            maxLength={160}
            disabled={busy}
            aria-invalid={Boolean(validation)}
            aria-describedby={validation ? "task-title-error" : undefined}
          />
        </label>
        {validation && <p id="task-title-error" className={styles.error}>{validation}</p>}
        <label>
          <span>Beschreibung <small>optional</small></span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Notizen, erster Schritt oder hilfreicher Kontext"
            rows={5}
            maxLength={2000}
            disabled={busy}
          />
        </label>
        <div className={styles.actions}>
          <button type="button" className="button button--ghost" onClick={onClose} disabled={busy}>Abbrechen</button>
          <button type="submit" className="button button--primary" disabled={busy}>{busy ? "Speichert …" : "Speichern"}</button>
        </div>
      </form>
    </Modal>
  );
}
