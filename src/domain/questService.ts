import { parseSidequestDocument } from "./schema";
import type { SidequestDocument, SidequestTask, TaskInput } from "./types";

export type RandomSource = (upperExclusive: number) => number;

function normalizeInput(input: TaskInput): TaskInput {
  const title = input.title.trim();
  const description = input.description?.trim();
  if (!title) {
    throw new Error("Bitte gib einen Titel ein.");
  }
  return { title, ...(description ? { description } : {}) };
}

function findTask(document: SidequestDocument, taskId: string): SidequestTask {
  const task = document.tasks.find((candidate) => candidate.id === taskId);
  if (!task) {
    throw new Error("Die Aufgabe wurde nicht gefunden. Bitte lade die Daten neu.");
  }
  return task;
}

function clone(document: SidequestDocument): SidequestDocument {
  return structuredClone(document);
}

function validate(document: SidequestDocument): SidequestDocument {
  return parseSidequestDocument(document);
}

export function secureRandomIndex(upperExclusive: number): number {
  if (!Number.isSafeInteger(upperExclusive) || upperExclusive <= 0) {
    throw new Error("Die Obergrenze muss eine positive Ganzzahl sein.");
  }

  const maxUint32 = 0x1_0000_0000;
  const limit = maxUint32 - (maxUint32 % upperExclusive);
  const values = new Uint32Array(1);
  do {
    crypto.getRandomValues(values);
  } while (values[0] >= limit);
  return values[0] % upperExclusive;
}

export function availableCandidates(
  document: SidequestDocument,
  now = new Date()
): SidequestTask[] {
  const nowMs = now.getTime();
  return document.tasks.filter(
    (task) =>
      task.state === "available" &&
      task.id !== document.activeTaskId &&
      (!task.deferredUntil || new Date(task.deferredUntil).getTime() <= nowMs)
  );
}

export function drawQuest(
  document: SidequestDocument,
  random: RandomSource = secureRandomIndex,
  now = new Date()
): SidequestTask | null {
  if (document.activeTaskId) {
    throw new Error("Beende oder verlasse zuerst deine aktive Sidequest.");
  }
  const candidates = availableCandidates(document, now);
  return candidates.length ? candidates[random(candidates.length)] : null;
}

export function addTask(
  document: SidequestDocument,
  input: TaskInput,
  now = new Date(),
  id: string = crypto.randomUUID()
): SidequestDocument {
  const normalized = normalizeInput(input);
  const timestamp = now.toISOString();
  const next = clone(document);
  next.tasks.push({
    id,
    title: normalized.title,
    ...(normalized.description ? { description: normalized.description } : {}),
    state: "available",
    createdAt: timestamp,
    updatedAt: timestamp
  });
  return validate(next);
}

export function editTask(
  document: SidequestDocument,
  taskId: string,
  input: TaskInput,
  now = new Date()
): SidequestDocument {
  const normalized = normalizeInput(input);
  const next = clone(document);
  const task = findTask(next, taskId);
  task.title = normalized.title;
  if (normalized.description) task.description = normalized.description;
  else delete task.description;
  task.updatedAt = now.toISOString();
  return validate(next);
}

export function acceptQuest(
  document: SidequestDocument,
  taskId: string,
  now = new Date()
): SidequestDocument {
  if (document.activeTaskId) {
    throw new Error("Es kann nur eine aktive Sidequest geben.");
  }
  const next = clone(document);
  const task = findTask(next, taskId);
  if (task.state !== "available") throw new Error("Diese Aufgabe ist nicht verfügbar.");
  delete task.deferredUntil;
  task.updatedAt = now.toISOString();
  next.activeTaskId = taskId;
  return validate(next);
}

export function deferTask(
  document: SidequestDocument,
  taskId: string,
  now = new Date()
): SidequestDocument {
  const next = clone(document);
  const task = findTask(next, taskId);
  if (task.state !== "available") throw new Error("Diese Aufgabe ist nicht verfügbar.");
  task.deferredUntil = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  task.updatedAt = now.toISOString();
  if (next.activeTaskId === taskId) next.activeTaskId = null;
  return validate(next);
}

export function hideTask(
  document: SidequestDocument,
  taskId: string,
  now = new Date()
): SidequestDocument {
  const next = clone(document);
  const task = findTask(next, taskId);
  task.state = "hidden";
  task.updatedAt = now.toISOString();
  delete task.deferredUntil;
  delete task.completedAt;
  if (next.activeTaskId === taskId) next.activeTaskId = null;
  return validate(next);
}

export function completeTask(
  document: SidequestDocument,
  taskId: string,
  now = new Date()
): SidequestDocument {
  const next = clone(document);
  const task = findTask(next, taskId);
  const timestamp = now.toISOString();
  task.state = "completed";
  task.completedAt = timestamp;
  task.updatedAt = timestamp;
  delete task.deferredUntil;
  if (next.activeTaskId === taskId) next.activeTaskId = null;
  return validate(next);
}

export function releaseTask(
  document: SidequestDocument,
  taskId: string,
  now = new Date()
): SidequestDocument {
  const next = clone(document);
  const task = findTask(next, taskId);
  task.state = "available";
  task.updatedAt = now.toISOString();
  delete task.completedAt;
  delete task.deferredUntil;
  if (next.activeTaskId === taskId) next.activeTaskId = null;
  return validate(next);
}

export function restoreTask(
  document: SidequestDocument,
  taskId: string,
  now = new Date()
): SidequestDocument {
  return releaseTask(document, taskId, now);
}

export function deleteTask(document: SidequestDocument, taskId: string): SidequestDocument {
  const next = clone(document);
  findTask(next, taskId);
  next.tasks = next.tasks.filter((task) => task.id !== taskId);
  if (next.activeTaskId === taskId) next.activeTaskId = null;
  return validate(next);
}

export function stampRevision(
  document: SidequestDocument,
  previousRevision: number,
  now = new Date()
): SidequestDocument {
  const next = clone(document);
  next.revision = previousRevision + 1;
  next.updatedAt = now.toISOString();
  return validate(next);
}
