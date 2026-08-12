import { z } from "zod";
import type { SidequestDocument } from "./types";

const taskSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().trim().min(1),
    description: z.string().optional(),
    state: z.enum(["available", "completed", "hidden"]),
    deferredUntil: z.iso.datetime().optional(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    completedAt: z.iso.datetime().optional()
  })
  .superRefine((task, context) => {
    if (task.state === "completed" && !task.completedAt) {
      context.addIssue({
        code: "custom",
        path: ["completedAt"],
        message: "Erledigte Aufgaben benötigen completedAt."
      });
    }
    if (task.state !== "completed" && task.completedAt) {
      context.addIssue({
        code: "custom",
        path: ["completedAt"],
        message: "Nur erledigte Aufgaben dürfen completedAt besitzen."
      });
    }
  });

export const sidequestDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    revision: z.number().int().nonnegative(),
    updatedAt: z.iso.datetime(),
    activeTaskId: z.string().min(1).nullable(),
    tasks: z.array(taskSchema)
  })
  .superRefine((document, context) => {
    const ids = new Set<string>();
    for (const [index, task] of document.tasks.entries()) {
      if (ids.has(task.id)) {
        context.addIssue({
          code: "custom",
          path: ["tasks", index, "id"],
          message: "Aufgaben-IDs müssen eindeutig sein."
        });
      }
      ids.add(task.id);
    }

    if (document.activeTaskId) {
      const activeTask = document.tasks.find((task) => task.id === document.activeTaskId);
      if (!activeTask || activeTask.state !== "available") {
        context.addIssue({
          code: "custom",
          path: ["activeTaskId"],
          message: "Die aktive Sidequest muss auf eine verfügbare Aufgabe verweisen."
        });
      }
    }
  });

export function parseSidequestDocument(value: unknown): SidequestDocument {
  return sidequestDocumentSchema.parse(value) as SidequestDocument;
}

export function createEmptyDocument(now = new Date()): SidequestDocument {
  return {
    schemaVersion: 1,
    revision: 0,
    updatedAt: now.toISOString(),
    activeTaskId: null,
    tasks: []
  };
}
