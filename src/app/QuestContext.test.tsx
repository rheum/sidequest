import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { createEmptyDocument } from "../domain/schema";
import type { SidequestDocument } from "../domain/types";
import type { AuthProvider } from "../infrastructure/auth";
import type { QuestRepository } from "../infrastructure/driveRepository";
import { QuestProvider, useQuest } from "./QuestContext";

class FakeAuth implements AuthProvider {
  getAccessToken() { return "token"; }
  async connect() { return { accessToken: "token", account: { permissionId: "user-1", displayName: "Ada" } }; }
  async disconnect() {}
}

class FakeRepository implements QuestRepository {
  document: SidequestDocument = createEmptyDocument(new Date("2026-08-12T10:00:00.000Z"));
  async loadOrCreate() { return { document: this.document, fileId: "file-1", duplicates: [] }; }
  async load() { return structuredClone(this.document); }
  async save(_fileId: string, document: SidequestDocument) { this.document = structuredClone(document); }
  async deleteFiles() {}
}

function Harness() {
  const quest = useQuest();
  const [title, setTitle] = useState("Keller aufräumen");
  return <>
    <div data-testid="status">{quest.status}</div>
    <div data-testid="count">{quest.document?.tasks.length ?? 0}</div>
    <div data-testid="active">{quest.document?.activeTaskId ?? "none"}</div>
    <button onClick={() => void quest.connect()}>Verbinden</button>
    <input aria-label="Titel" value={title} onChange={(event) => setTitle(event.target.value)} />
    <button onClick={() => void quest.createTask({ title })}>Erstellen</button>
    <button onClick={() => quest.draw()}>Ziehen</button>
    {quest.proposal && <button onClick={() => void quest.accept(quest.proposal!.id)}>Annehmen</button>}
  </>;
}

describe("QuestProvider", () => {
  it("verbindet, speichert eine Aufgabe und nimmt sie als Quest an", async () => {
    const user = userEvent.setup();
    render(<QuestProvider authProvider={new FakeAuth()} repository={new FakeRepository()}><Harness /></QuestProvider>);

    await user.click(screen.getByText("Verbinden"));
    await screen.findByText("ready");
    await user.click(screen.getByText("Erstellen"));
    await screen.findByText("1");
    await user.click(screen.getByText("Ziehen"));
    await user.click(await screen.findByText("Annehmen"));

    await waitFor(() => expect(screen.getByTestId("active")).not.toHaveTextContent("none"));
    expect(screen.getByTestId("status")).toHaveTextContent("ready");
  });
});
