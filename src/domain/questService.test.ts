import { describe, expect, it, vi } from "vitest";
import { createEmptyDocument, parseSidequestDocument } from "./schema";
import {
  acceptQuest,
  addTask,
  availableCandidates,
  completeTask,
  deferTask,
  drawQuest,
  hideTask,
  releaseTask,
  restoreTask,
  stampRevision
} from "./questService";

const NOW = new Date("2026-08-12T10:00:00.000Z");

function documentWithTasks() {
  let document = createEmptyDocument(NOW);
  document = addTask(document, { title: "Keller aufräumen" }, NOW, "task-a");
  document = addTask(document, { title: "Termin vereinbaren" }, NOW, "task-b");
  document = addTask(document, { title: "Ablage sortieren" }, NOW, "task-c");
  return document;
}

describe("QuestService", () => {
  it("zieht mit der injizierten Zufallsquelle einen gleichberechtigten Kandidaten", () => {
    const random = vi.fn(() => 1);
    const document = documentWithTasks();

    expect(drawQuest(document, random, NOW)?.id).toBe("task-b");
    expect(random).toHaveBeenCalledWith(3);
  });

  it("schließt aktive, erledigte, ausgeblendete und pausierte Aufgaben aus", () => {
    let document = documentWithTasks();
    document = acceptQuest(document, "task-a", NOW);
    document = completeTask(document, "task-b", NOW);
    document = hideTask(document, "task-c", NOW);
    document = addTask(document, { title: "Später" }, NOW, "task-d");
    document = deferTask(document, "task-d", NOW);

    expect(availableCandidates(document, NOW)).toEqual([]);
    expect(availableCandidates(document, new Date("2026-08-13T10:00:00.001Z"))).toHaveLength(1);
  });

  it("erzwingt genau eine aktive Quest", () => {
    const active = acceptQuest(documentWithTasks(), "task-a", NOW);
    expect(() => acceptQuest(active, "task-b", NOW)).toThrow("nur eine aktive");
    expect(() => drawQuest(active, () => 0, NOW)).toThrow("aktive Sidequest");
  });

  it("kann eine Quest erledigen, zurücklegen und wiederherstellen", () => {
    const active = acceptQuest(documentWithTasks(), "task-a", NOW);
    const released = releaseTask(active, "task-a", NOW);
    expect(released.activeTaskId).toBeNull();

    const completed = completeTask(released, "task-a", NOW);
    expect(completed.tasks[0]).toMatchObject({ state: "completed", completedAt: NOW.toISOString() });

    const restored = restoreTask(completed, "task-a", NOW);
    expect(restored.tasks[0].state).toBe("available");
    expect(restored.tasks[0].completedAt).toBeUndefined();
  });

  it("trimmt Eingaben, lehnt leere Titel ab und erhöht Revisionen", () => {
    const empty = createEmptyDocument(NOW);
    expect(() => addTask(empty, { title: "   " }, NOW, "x")).toThrow("Titel");

    const withTask = addTask(empty, { title: "  Etwas tun  ", description: "  Loslegen  " }, NOW, "x");
    expect(withTask.tasks[0]).toMatchObject({ title: "Etwas tun", description: "Loslegen" });
    expect(stampRevision(withTask, 7, NOW).revision).toBe(8);
  });

  it("weist doppelte IDs und ungültige completedAt-Zustände zurück", () => {
    const document = documentWithTasks();
    const duplicate = { ...document, tasks: [...document.tasks, { ...document.tasks[0] }] };
    expect(() => parseSidequestDocument(duplicate)).toThrow();

    const invalidCompleted = structuredClone(document);
    invalidCompleted.tasks[0].state = "completed";
    expect(() => parseSidequestDocument(invalidCompleted)).toThrow();
  });
});
