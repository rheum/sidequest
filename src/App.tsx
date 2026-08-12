import { useMemo, useState } from "react";
import { HashRouter, NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { availableCandidates } from "./domain/questService";
import type { SidequestTask, TaskInput, TaskState } from "./domain/types";
import { QuestProvider, useQuest } from "./app/QuestContext";
import { TaskForm } from "./components/TaskForm";
import { Modal } from "./components/Modal";
import {
  CheckIcon,
  ClockIcon,
  CloudIcon,
  EyeOffIcon,
  ListIcon,
  PencilIcon,
  PlusIcon,
  ReturnIcon,
  SparkIcon,
  TrashIcon
} from "./components/Icons";
import styles from "./App.module.css";

type ConfirmState = {
  title: string;
  body: string;
  action: string;
  danger?: boolean;
  onConfirm: () => Promise<boolean>;
};

export function AppShell() {
  const quest = useQuest();
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const busy = quest.status === "saving" || quest.status === "connecting";

  const downloadRaw = () => {
    if (!quest.rawData) return;
    const url = URL.createObjectURL(new Blob([quest.rawData], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "sidequests-v1-invalid.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandMark}><SparkIcon /></span>
          <span>Sidequest</span>
        </div>
        {quest.account && (
          <button className={styles.account} type="button" onClick={() => void quest.disconnect()} title="Google Drive trennen">
            <span className={styles.onlineDot} />
            <span>{quest.account.displayName}</span>
          </button>
        )}
      </header>

      <main className={styles.main}>
        {quest.status === "blocked" ? (
          <BlockedView onDownload={downloadRaw} />
        ) : !quest.document ? (
          <ConnectView />
        ) : (
          <Routes>
            <Route path="/" element={<QuestPage askConfirm={setConfirm} />} />
            <Route path="/tasks" element={<TasksPage askConfirm={setConfirm} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>

      {quest.document && quest.status !== "blocked" && (
        <nav className={styles.nav} aria-label="Hauptnavigation">
          <NavLink to="/" end className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ""}`}>
            <SparkIcon /><span>Sidequest</span>
          </NavLink>
          <NavLink to="/tasks" className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ""}`}>
            <ListIcon /><span>Aufgaben</span>
          </NavLink>
        </nav>
      )}

      {quest.status === "saving" && <div className={styles.syncStatus} role="status"><span className={styles.spinner} /> Speichert in Drive …</div>}

      {quest.document && quest.status !== "blocked" && (quest.error || quest.message) && (
        <div className={`${styles.toast} ${quest.error ? styles.toastError : ""}`} role={quest.error ? "alert" : "status"}>
          <span>{quest.error || quest.message}</span>
          {quest.status === "reauth" ? (
            <button type="button" onClick={() => void quest.reconnect()}>Neu verbinden</button>
          ) : (
            <button type="button" onClick={quest.clearMessage} aria-label="Meldung schließen">×</button>
          )}
        </div>
      )}

      {quest.duplicates.length > 0 && quest.status !== "blocked" && (
        <div className={styles.duplicateBanner} role="status">
          <span><strong>Doppelte Drive-Dateien</strong><small>Die neueste gültige Datei wird verwendet.</small></span>
          <button type="button" onClick={() => setConfirm({
            title: "Doppelte Dateien entfernen?",
            body: `${quest.duplicates.length} nicht verwendete Datendatei(en) werden endgültig aus dem App-Speicher gelöscht.`,
            action: "Duplikate entfernen",
            danger: true,
            onConfirm: quest.repairDuplicates
          })}>Reparieren</button>
        </div>
      )}

      {confirm && (
        <Modal title={confirm.title} onClose={() => !confirmBusy && setConfirm(null)}>
          <p className={styles.confirmBody}>{confirm.body}</p>
          <div className={styles.confirmActions}>
            <button type="button" className="button button--ghost" onClick={() => setConfirm(null)} disabled={confirmBusy}>Abbrechen</button>
            <button
              type="button"
              className={`button ${confirm.danger ? "button--danger" : "button--primary"}`}
              disabled={confirmBusy || busy}
              onClick={async () => {
                setConfirmBusy(true);
                if (await confirm.onConfirm()) setConfirm(null);
                setConfirmBusy(false);
              }}
            >{confirmBusy ? "Bitte warten …" : confirm.action}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ConnectView() {
  const { connect, configured, status, error } = useQuest();
  const busy = status === "connecting";
  return (
    <section className={styles.connectView}>
      <div className={styles.heroArt} aria-hidden="true">
        <span className={styles.heroOrb}><SparkIcon /></span>
        <span className={styles.heroDotOne} />
        <span className={styles.heroDotTwo} />
      </div>
      <p className={styles.eyebrow}>Bereit für eine kleine Mission?</p>
      <h1>Mach aus Aufschieben eine Sidequest.</h1>
      <p className={styles.lead}>Zieh eine zufällige Aufgabe, nimm sie an und kümmere dich nur um diesen einen nächsten Schritt.</p>
      <button className="button button--primary button--large" type="button" onClick={() => void connect()} disabled={busy || !configured}>
        <CloudIcon /> {busy ? "Verbindet …" : "Mit Google Drive verbinden"}
      </button>
      {!configured && <p className={styles.configHint}>Für den Start fehlt noch die Google-Client-ID. Siehe README.</p>}
      {error && <p className={styles.inlineError} role="alert">{error}</p>}
      <p className={styles.privacyNote}>Deine Aufgaben liegen nur in deinem persönlichen Google Drive.</p>
    </section>
  );
}

function BlockedView({ onDownload }: { onDownload: () => void }) {
  const { error, disconnect } = useQuest();
  return (
    <section className={styles.blockedView}>
      <span className={styles.warningMark}>!</span>
      <p className={styles.eyebrow}>Daten geschützt</p>
      <h1>Diese Datei wird nicht überschrieben.</h1>
      <p>{error}</p>
      <div className={styles.stackActions}>
        <button type="button" className="button button--primary" onClick={onDownload}>Rohdatei herunterladen</button>
        <button type="button" className="button button--ghost" onClick={() => void disconnect()}>Drive trennen</button>
      </div>
    </section>
  );
}

function QuestPage({ askConfirm }: { askConfirm: (state: ConfirmState) => void }) {
  const quest = useQuest();
  const navigate = useNavigate();
  const [editTask, setEditTask] = useState<SidequestTask | null>(null);
  const document = quest.document!;
  const active = document.tasks.find((task) => task.id === document.activeTaskId) ?? null;
  const candidates = availableCandidates(document).length;
  const busy = quest.status !== "ready";

  const removeWithConfirmation = (task: SidequestTask) => askConfirm({
    title: "Aufgabe endgültig löschen?",
    body: `„${task.title}“ wird unwiderruflich aus deinem Aufgabenbestand entfernt.`,
    action: "Endgültig löschen",
    danger: true,
    onConfirm: () => quest.remove(task.id)
  });

  if (active) {
    return (
      <section className={styles.questPage}>
        <div className={styles.pageIntro}>
          <p className={styles.eyebrow}>Dein Fokus für jetzt</p>
          <h1>Aktive Sidequest</h1>
        </div>
        <QuestCard task={active} tone="active" />
        <button className="button button--success button--large" type="button" disabled={busy} onClick={() => void quest.complete(active.id)}><CheckIcon /> Quest erledigt</button>
        <div className={styles.secondaryGrid}>
          <button className="button button--ghost" type="button" disabled={busy} onClick={() => void quest.release(active.id)}><ReturnIcon /> Zurücklegen</button>
          <button className="button button--ghost" type="button" disabled={busy} onClick={() => setEditTask(active)}><PencilIcon /> Bearbeiten</button>
        </div>
        <button className={styles.textDanger} type="button" disabled={busy} onClick={() => removeWithConfirmation(active)}><TrashIcon /> Sidequest löschen</button>
        {editTask && <TaskForm task={editTask} busy={busy} onClose={() => setEditTask(null)} onSubmit={(input) => quest.updateTask(editTask.id, input)} />}
      </section>
    );
  }

  if (quest.proposal) {
    const proposal = quest.proposal;
    return (
      <section className={styles.questPage}>
        <div className={styles.pageIntro}>
          <p className={styles.eyebrow}>Das Schicksal hat gewählt</p>
          <h1>Deine Sidequest</h1>
        </div>
        <QuestCard task={proposal} tone="proposal" />
        <button className="button button--primary button--large" type="button" disabled={busy} onClick={() => void quest.accept(proposal.id)}><SparkIcon /> Sidequest annehmen</button>
        <div className={styles.optionList}>
          <button type="button" disabled={busy} onClick={() => void quest.defer(proposal.id)}><ClockIcon /><span><strong>Später</strong><small>Für 24 Stunden zurückstellen</small></span></button>
          <button type="button" disabled={busy} onClick={() => void quest.hide(proposal.id)}><EyeOffIcon /><span><strong>Ausblenden</strong><small>Nicht mehr zufällig vorschlagen</small></span></button>
          <button type="button" disabled={busy} onClick={() => removeWithConfirmation(proposal)}><TrashIcon /><span><strong>Löschen</strong><small>Endgültig entfernen</small></span></button>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.drawView}>
      <div className={styles.drawIllustration} aria-hidden="true">
        <div className={styles.die}><span>✦</span></div>
        <span className={styles.sparkOne}>✦</span><span className={styles.sparkTwo}>✦</span>
      </div>
      <p className={styles.eyebrow}>Was steht heute an?</p>
      <h1>Lass das Schicksal entscheiden.</h1>
      <p className={styles.lead}>Eine Aufgabe. Kein Grübeln. Einfach anfangen.</p>
      <button className="button button--primary button--large" type="button" disabled={busy || candidates === 0} onClick={quest.draw}><SparkIcon /> Sidequest ziehen</button>
      <p className={styles.poolCount}>{candidates === 1 ? "1 Aufgabe wartet im Pool" : `${candidates} Aufgaben warten im Pool`}</p>
      {candidates === 0 && <button className={styles.inlineLink} type="button" onClick={() => navigate("/tasks")}>Aufgabe hinzufügen</button>}
    </section>
  );
}

function QuestCard({ task, tone }: { task: SidequestTask; tone: "active" | "proposal" }) {
  return (
    <article className={`${styles.questCard} ${tone === "active" ? styles.questCardActive : ""}`}>
      <span className={styles.questLabel}>{tone === "active" ? "Angenommen" : "Gezogen"}</span>
      <div className={styles.questGlyph}><SparkIcon /></div>
      <h2>{task.title}</h2>
      {task.description && <p>{task.description}</p>}
    </article>
  );
}

function TasksPage({ askConfirm }: { askConfirm: (state: ConfirmState) => void }) {
  const quest = useQuest();
  const [filter, setFilter] = useState<TaskState>("available");
  const [editing, setEditing] = useState<SidequestTask | "new" | null>(null);
  const document = quest.document!;
  const busy = quest.status !== "ready";

  const counts = useMemo(() => ({
    available: document.tasks.filter((task) => task.state === "available").length,
    completed: document.tasks.filter((task) => task.state === "completed").length,
    hidden: document.tasks.filter((task) => task.state === "hidden").length
  }), [document.tasks]);

  const tasks = useMemo(
    () => document.tasks.filter((task) => task.state === filter).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [document.tasks, filter]
  );

  const deleteWithConfirmation = (task: SidequestTask) => askConfirm({
    title: "Aufgabe endgültig löschen?",
    body: `„${task.title}“ wird unwiderruflich gelöscht.`,
    action: "Endgültig löschen",
    danger: true,
    onConfirm: () => quest.remove(task.id)
  });

  return (
    <section className={styles.tasksPage}>
      <div className={styles.tasksHeader}>
        <div><p className={styles.eyebrow}>Dein Questlog</p><h1>Aufgaben</h1></div>
        <button className={styles.addButton} type="button" onClick={() => setEditing("new")} disabled={busy}><PlusIcon /> <span>Neu</span></button>
      </div>

      <div className={styles.tabs} aria-label="Aufgabenstatus">
        {(["available", "completed", "hidden"] as const).map((state) => (
          <button key={state} aria-pressed={filter === state} className={filter === state ? styles.tabActive : ""} onClick={() => setFilter(state)}>
            {state === "available" ? "Offen" : state === "completed" ? "Erledigt" : "Ausgeblendet"}<span>{counts[state]}</span>
          </button>
        ))}
      </div>

      {tasks.length ? (
        <div className={styles.taskList}>
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              active={task.id === document.activeTaskId}
              busy={busy}
              onEdit={() => setEditing(task)}
              onDelete={() => deleteWithConfirmation(task)}
              onRestore={() => void quest.restore(task.id)}
            />
          ))}
        </div>
      ) : (
        <div className={styles.emptyList}>
          <span>{filter === "available" ? "✦" : filter === "completed" ? "✓" : "◌"}</span>
          <h2>{filter === "available" ? "Noch keine Aufgaben" : filter === "completed" ? "Noch nichts abgehakt" : "Nichts ausgeblendet"}</h2>
          <p>{filter === "available" ? "Füge etwas hinzu, das du endlich angehen möchtest." : "Hier erscheinen passende Aufgaben."}</p>
          {filter === "available" && <button className="button button--primary" type="button" onClick={() => setEditing("new")}><PlusIcon /> Erste Aufgabe</button>}
        </div>
      )}

      {editing && (
        <TaskForm
          task={editing === "new" ? undefined : editing}
          busy={busy}
          onClose={() => setEditing(null)}
          onSubmit={(input: TaskInput) => editing === "new" ? quest.createTask(input) : quest.updateTask(editing.id, input)}
        />
      )}
    </section>
  );
}

function TaskRow({ task, active, busy, onEdit, onDelete, onRestore }: {
  task: SidequestTask;
  active: boolean;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  const deferred = task.deferredUntil && new Date(task.deferredUntil) > new Date();
  return (
    <article className={styles.taskRow}>
      <div className={`${styles.taskStateIcon} ${task.state === "completed" ? styles.taskStateDone : ""}`}>
        {task.state === "completed" ? <CheckIcon /> : task.state === "hidden" ? <EyeOffIcon /> : <SparkIcon />}
      </div>
      <div className={styles.taskBody}>
        <div className={styles.taskTitleLine}><h2>{task.title}</h2>{active && <span className={styles.activeBadge}>Aktiv</span>}</div>
        {task.description && <p>{task.description}</p>}
        {deferred && <small><ClockIcon /> Pausiert bis {new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(task.deferredUntil!))}</small>}
      </div>
      <div className={styles.taskActions}>
        <button type="button" onClick={onEdit} disabled={busy} aria-label={`${task.title} bearbeiten`}><PencilIcon /></button>
        {task.state !== "available" && (
          <button type="button" onClick={onRestore} disabled={busy} aria-label={`${task.title} wiederherstellen`}><ReturnIcon /></button>
        )}
        <button type="button" onClick={onDelete} disabled={busy} aria-label={`${task.title} löschen`}><TrashIcon /></button>
      </div>
    </article>
  );
}

export default function App() {
  return <QuestProvider><HashRouter><AppShell /></HashRouter></QuestProvider>;
}
