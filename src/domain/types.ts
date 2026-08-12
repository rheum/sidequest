export type TaskState = "available" | "completed" | "hidden";

export interface SidequestTask {
  id: string;
  title: string;
  description?: string;
  state: TaskState;
  deferredUntil?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface SidequestDocument {
  schemaVersion: 1;
  revision: number;
  updatedAt: string;
  activeTaskId: string | null;
  tasks: SidequestTask[];
}

export interface TaskInput {
  title: string;
  description?: string;
}

export interface AccountInfo {
  permissionId: string;
  displayName: string;
}
