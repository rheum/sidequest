import { describe, expect, it, vi } from "vitest";
import { createEmptyDocument } from "../domain/schema";
import { GoogleDriveRepository } from "./driveRepository";
import { DataIntegrityError } from "./errors";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("GoogleDriveRepository", () => {
  it("erstellt bei der Erstnutzung die Datendatei", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ files: [] }))
      .mockResolvedValueOnce(jsonResponse({ id: "new-file" }));
    const repository = new GoogleDriveRepository(() => "token", fetcher, async () => undefined);

    const result = await repository.loadOrCreate();

    expect(result.fileId).toBe("new-file");
    expect(result.document).toMatchObject({ schemaVersion: 1, revision: 0, tasks: [] });
    expect(fetcher.mock.calls[1][1]).toMatchObject({ method: "POST" });
  });

  it("lädt die neueste gültige Datei und meldet Duplikate", async () => {
    const valid = createEmptyDocument(new Date("2026-08-12T10:00:00.000Z"));
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ files: [
        { id: "bad", name: "sidequests-v1.json", modifiedTime: "2026-08-12T11:00:00Z" },
        { id: "good", name: "sidequests-v1.json", modifiedTime: "2026-08-12T10:00:00Z" }
      ] }))
      .mockResolvedValueOnce(new Response("not-json"))
      .mockResolvedValueOnce(jsonResponse(valid));
    const repository = new GoogleDriveRepository(() => "token", fetcher, async () => undefined);

    const result = await repository.loadOrCreate();

    expect(result.fileId).toBe("good");
    expect(result.duplicates).toEqual([expect.objectContaining({ id: "bad", isValid: false })]);
  });

  it("überschreibt keine einzelne ungültige Datei", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ files: [
        { id: "bad", name: "sidequests-v1.json", modifiedTime: "2026-08-12T11:00:00Z" }
      ] }))
      .mockResolvedValueOnce(new Response("not-json"));
    const repository = new GoogleDriveRepository(() => "token", fetcher, async () => undefined);

    await expect(repository.loadOrCreate()).rejects.toBeInstanceOf(DataIntegrityError);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("wiederholt Rate-Limits und temporäre Serverfehler", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: { message: "busy" } }, 429))
      .mockResolvedValueOnce(jsonResponse({ error: { message: "down" } }, 503))
      .mockResolvedValueOnce(jsonResponse({ files: [] }))
      .mockResolvedValueOnce(jsonResponse({ id: "new-file" }));
    const sleep = vi.fn(async () => undefined);
    const repository = new GoogleDriveRepository(() => "token", fetcher, sleep);

    await repository.loadOrCreate();

    expect(sleep).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
});
