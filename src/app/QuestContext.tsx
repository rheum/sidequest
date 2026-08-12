import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import {
  acceptQuest,
  addTask,
  completeTask,
  deferTask,
  deleteTask,
  drawQuest,
  editTask,
  hideTask,
  releaseTask,
  restoreTask,
  stampRevision
} from "../domain/questService";
import type { AccountInfo, SidequestDocument, SidequestTask, TaskInput } from "../domain/types";
import { GoogleAuthProvider, type AuthProvider } from "../infrastructure/auth";
import {
  GoogleDriveRepository,
  type DuplicateFile,
  type QuestRepository
} from "../infrastructure/driveRepository";
import { DataIntegrityError, DriveError } from "../infrastructure/errors";

type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "ready"
  | "saving"
  | "reauth"
  | "blocked";

type Transform = (document: SidequestDocument) => SidequestDocument;

interface PendingMutation {
  transform: Transform;
  successMessage: string;
  accountId: string;
}

interface QuestContextValue {
  status: ConnectionStatus;
  document: SidequestDocument | null;
  account: AccountInfo | null;
  proposal: SidequestTask | null;
  duplicates: DuplicateFile[];
  message: string | null;
  error: string | null;
  rawData: string | null;
  configured: boolean;
  connect: () => Promise<void>;
  reconnect: () => Promise<void>;
  disconnect: () => Promise<void>;
  clearMessage: () => void;
  draw: () => void;
  createTask: (input: TaskInput) => Promise<boolean>;
  updateTask: (taskId: string, input: TaskInput) => Promise<boolean>;
  accept: (taskId: string) => Promise<boolean>;
  defer: (taskId: string) => Promise<boolean>;
  hide: (taskId: string) => Promise<boolean>;
  complete: (taskId: string) => Promise<boolean>;
  release: (taskId: string) => Promise<boolean>;
  restore: (taskId: string) => Promise<boolean>;
  remove: (taskId: string) => Promise<boolean>;
  repairDuplicates: () => Promise<boolean>;
}

const QuestContext = createContext<QuestContextValue | null>(null);

interface QuestProviderProps {
  children: ReactNode;
  authProvider?: AuthProvider;
  repository?: QuestRepository;
  clientId?: string;
}

export function QuestProvider({
  children,
  authProvider: suppliedAuth,
  repository: suppliedRepository,
  clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ""
}: QuestProviderProps) {
  const authRef = useRef<AuthProvider>(suppliedAuth ?? new GoogleAuthProvider(clientId));
  const repositoryRef = useRef<QuestRepository>(
    suppliedRepository ?? new GoogleDriveRepository(() => authRef.current.getAccessToken())
  );
  const mutationQueue = useRef<Promise<unknown>>(Promise.resolve());
  const pendingMutation = useRef<PendingMutation | null>(null);
  const fileId = useRef<string | null>(null);

  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [document, setDocument] = useState<SidequestDocument | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateFile[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rawData, setRawData] = useState<string | null>(null);

  const loadAccount = useCallback(async (nextAccount: AccountInfo) => {
    const loaded = await repositoryRef.current.loadOrCreate();
    fileId.current = loaded.fileId;
    setDocument(loaded.document);
    setAccount(nextAccount);
    setDuplicates(loaded.duplicates);
    setProposalId(null);
    setRawData(null);
    setStatus("ready");
    if (loaded.duplicates.length) {
      setMessage(`${loaded.duplicates.length} doppelte Datendatei(en) gefunden.`);
    } else {
      setMessage("Mit Google Drive verbunden.");
    }
  }, []);

  const handleError = useCallback((cause: unknown) => {
    if (cause instanceof DataIntegrityError) {
      setStatus("blocked");
      setRawData(cause.rawData);
      setError(cause.message);
      return;
    }
    setError(cause instanceof Error ? cause.message : "Etwas ist schiefgelaufen.");
    setStatus((current) => (current === "connecting" ? "disconnected" : "ready"));
  }, []);

  const connect = useCallback(async () => {
    setStatus("connecting");
    setError(null);
    setMessage(null);
    try {
      const session = await authRef.current.connect();
      await loadAccount(session.account);
    } catch (cause) {
      handleError(cause);
    }
  }, [handleError, loadAccount]);

  const executeMutation = useCallback(
    async (transform: Transform, successMessage: string): Promise<boolean> => {
      const targetFileId = fileId.current;
      if (!targetFileId || !account) return false;
      setStatus("saving");
      setError(null);

      try {
        const latest = await repositoryRef.current.load(targetFileId);
        const transformed = transform(latest);
        const next = stampRevision(transformed, latest.revision);
        await repositoryRef.current.save(targetFileId, next);
        setDocument(next);
        setMessage(successMessage);
        setStatus("ready");
        return true;
      } catch (cause) {
        if (cause instanceof DriveError && cause.status === 401) {
          pendingMutation.current = {
            transform,
            successMessage,
            accountId: account.permissionId
          };
          setStatus("reauth");
          setError("Die Verbindung ist abgelaufen. Verbinde Google Drive erneut, um fortzufahren.");
          return false;
        }
        handleError(cause);
        return false;
      }
    },
    [account, handleError]
  );

  const mutate = useCallback(
    (transform: Transform, successMessage: string): Promise<boolean> => {
      const operation = mutationQueue.current.then(() => executeMutation(transform, successMessage));
      mutationQueue.current = operation.catch(() => undefined);
      return operation;
    },
    [executeMutation]
  );

  const reconnect = useCallback(async () => {
    setStatus("connecting");
    setError(null);
    try {
      const session = await authRef.current.connect();
      const pending = pendingMutation.current;
      pendingMutation.current = null;
      const expectedAccountId = pending?.accountId ?? account?.permissionId;
      if (!expectedAccountId || session.account.permissionId !== expectedAccountId) {
        await loadAccount(session.account);
        setMessage(
          pending
            ? "Anderes Google-Konto erkannt. Die nicht gespeicherte Aktion wurde verworfen."
            : "Mit Google Drive verbunden."
        );
        return;
      }
      setAccount(session.account);
      if (pending) {
        await executeMutation(pending.transform, pending.successMessage);
      } else {
        await loadAccount(session.account);
      }
    } catch (cause) {
      if (cause instanceof DataIntegrityError) {
        handleError(cause);
      } else {
        setError(cause instanceof Error ? cause.message : "Google Drive konnte nicht erneut verbunden werden.");
        setStatus("reauth");
      }
    }
  }, [account, executeMutation, handleError, loadAccount]);

  const disconnect = useCallback(async () => {
    await authRef.current.disconnect();
    pendingMutation.current = null;
    fileId.current = null;
    setDocument(null);
    setAccount(null);
    setProposalId(null);
    setDuplicates([]);
    setRawData(null);
    setError(null);
    setMessage(null);
    setStatus("disconnected");
  }, []);

  const draw = useCallback(() => {
    if (!document) return;
    try {
      const task = drawQuest(document);
      setProposalId(task?.id ?? null);
      setError(task ? null : "Gerade ist keine Aufgabe für eine neue Sidequest verfügbar.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Es konnte keine Sidequest gezogen werden.");
    }
  }, [document]);

  const action = useCallback(
    async (
      transform: Transform,
      successMessage: string,
      options: { clearProposal?: boolean } = {}
    ) => {
      const success = await mutate(transform, successMessage);
      if (success && options.clearProposal) setProposalId(null);
      return success;
    },
    [mutate]
  );

  const value = useMemo<QuestContextValue>(
    () => ({
      status,
      document,
      account,
      proposal: document?.tasks.find((task) => task.id === proposalId) ?? null,
      duplicates,
      message,
      error,
      rawData,
      configured: Boolean(clientId || suppliedAuth),
      connect,
      reconnect,
      disconnect,
      clearMessage: () => {
        setMessage(null);
        setError(null);
      },
      draw,
      createTask: (input) => action((current) => addTask(current, input), "Aufgabe gespeichert."),
      updateTask: (taskId, input) =>
        action((current) => editTask(current, taskId, input), "Aufgabe aktualisiert."),
      accept: (taskId) =>
        action((current) => acceptQuest(current, taskId), "Sidequest angenommen.", {
          clearProposal: true
        }),
      defer: (taskId) =>
        action((current) => deferTask(current, taskId), "Die Aufgabe pausiert für 24 Stunden.", {
          clearProposal: true
        }),
      hide: (taskId) =>
        action((current) => hideTask(current, taskId), "Aufgabe ausgeblendet.", {
          clearProposal: true
        }),
      complete: (taskId) =>
        action((current) => completeTask(current, taskId), "Sidequest erledigt!"),
      release: (taskId) =>
        action((current) => releaseTask(current, taskId), "Sidequest zurückgelegt."),
      restore: (taskId) =>
        action((current) => restoreTask(current, taskId), "Aufgabe wiederhergestellt."),
      remove: (taskId) =>
        action((current) => deleteTask(current, taskId), "Aufgabe gelöscht.", {
          clearProposal: proposalId === taskId
        }),
      repairDuplicates: async () => {
        try {
          setStatus("saving");
          await repositoryRef.current.deleteFiles(duplicates.map((duplicate) => duplicate.id));
          setDuplicates([]);
          setMessage("Doppelte Datendateien wurden entfernt.");
          setStatus("ready");
          return true;
        } catch (cause) {
          if (cause instanceof DriveError && cause.status === 401) {
            setError("Die Verbindung ist abgelaufen. Verbinde Google Drive erneut und starte die Reparatur noch einmal.");
            setStatus("reauth");
          } else {
            handleError(cause);
          }
          return false;
        }
      }
    }),
    [
      account,
      action,
      clientId,
      connect,
      disconnect,
      document,
      draw,
      duplicates,
      error,
      handleError,
      loadAccount,
      message,
      proposalId,
      rawData,
      reconnect,
      status,
      suppliedAuth
    ]
  );

  return <QuestContext.Provider value={value}>{children}</QuestContext.Provider>;
}

export function useQuest(): QuestContextValue {
  const context = useContext(QuestContext);
  if (!context) throw new Error("useQuest muss innerhalb des QuestProvider verwendet werden.");
  return context;
}
