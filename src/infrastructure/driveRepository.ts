import { ZodError } from "zod";
import { createEmptyDocument, parseSidequestDocument } from "../domain/schema";
import type { SidequestDocument } from "../domain/types";
import { DataIntegrityError, DriveError } from "./errors";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
export const DATA_FILE_NAME = "sidequests-v1.json";

interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

export interface DuplicateFile extends DriveFile {
  isValid: boolean;
}

export interface LoadedDocument {
  document: SidequestDocument;
  fileId: string;
  duplicates: DuplicateFile[];
}

export interface QuestRepository {
  loadOrCreate(): Promise<LoadedDocument>;
  load(fileId: string): Promise<SidequestDocument>;
  save(fileId: string, document: SidequestDocument): Promise<void>;
  deleteFiles(fileIds: string[]): Promise<void>;
}

type Fetcher = typeof fetch;
type Sleeper = (milliseconds: number) => Promise<void>;

const defaultSleep: Sleeper = (milliseconds) =>
  new Promise((resolve) => window.setTimeout(resolve, milliseconds));

function errorMessage(status: number, body: unknown): string {
  if (typeof body === "object" && body && "error" in body) {
    const error = (body as { error?: { message?: string } }).error;
    if (error?.message) return error.message;
  }
  if (status === 401) return "Die Google-Drive-Verbindung ist abgelaufen.";
  if (status === 403) return "Google Drive hat den Zugriff abgelehnt.";
  if (status === 404) return "Die Sidequest-Datei wurde nicht gefunden.";
  if (status === 429) return "Google Drive ist gerade ausgelastet.";
  return "Google Drive konnte die Anfrage nicht verarbeiten.";
}

export class GoogleDriveRepository implements QuestRepository {
  constructor(
    private readonly tokenProvider: () => string | null,
    private readonly fetcher: Fetcher = (...arguments_) => fetch(...arguments_),
    private readonly sleep: Sleeper = defaultSleep
  ) {}

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const token = this.tokenProvider();
    if (!token) throw new DriveError("Google Drive ist nicht verbunden.", 401);

    let lastResponse: Response | null = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await this.fetcher(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          ...init.headers
        }
      });
      lastResponse = response;
      if (response.ok) return response;
      if (response.status !== 429 && response.status < 500) break;
      if (attempt < 3) await this.sleep(250 * 2 ** attempt);
    }

    let body: unknown;
    try {
      body = await lastResponse?.clone().json();
    } catch {
      body = undefined;
    }
    throw new DriveError(
      errorMessage(lastResponse?.status ?? 0, body),
      lastResponse?.status,
      typeof body === "object" && body && "error" in body
        ? (body as { error?: { errors?: Array<{ reason?: string }> } }).error?.errors?.[0]?.reason
        : undefined
    );
  }

  private async listFiles(): Promise<DriveFile[]> {
    const query = encodeURIComponent(`name = '${DATA_FILE_NAME}'`);
    const fields = encodeURIComponent("files(id,name,modifiedTime,size)");
    const response = await this.request(
      `${DRIVE_API}/files?spaces=appDataFolder&q=${query}&orderBy=modifiedTime%20desc&pageSize=100&fields=${fields}`
    );
    const body = (await response.json()) as { files?: DriveFile[] };
    return body.files ?? [];
  }

  private async loadRaw(fileId: string): Promise<string> {
    const response = await this.request(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
    return response.text();
  }

  private parseRaw(raw: string): SidequestDocument {
    try {
      return parseSidequestDocument(JSON.parse(raw));
    } catch (error) {
      const details = error instanceof ZodError ? error.issues[0]?.message : undefined;
      throw new DataIntegrityError(
        details
          ? `Die Sidequest-Datei ist ungültig: ${details}`
          : "Die Sidequest-Datei enthält kein gültiges JSON.",
        raw
      );
    }
  }

  private async create(document: SidequestDocument): Promise<string> {
    const boundary = `sidequest_${crypto.randomUUID()}`;
    const metadata = JSON.stringify({
      name: DATA_FILE_NAME,
      mimeType: "application/json",
      parents: ["appDataFolder"]
    });
    const body = [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      metadata,
      `--${boundary}`,
      "Content-Type: application/json",
      "",
      JSON.stringify(document),
      `--${boundary}--`
    ].join("\r\n");

    const response = await this.request(
      `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id`,
      {
        method: "POST",
        headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
        body
      }
    );
    const result = (await response.json()) as { id?: string };
    if (!result.id) throw new DriveError("Google Drive hat keine Datei-ID geliefert.");
    return result.id;
  }

  async loadOrCreate(): Promise<LoadedDocument> {
    const files = await this.listFiles();
    if (!files.length) {
      const document = createEmptyDocument();
      const fileId = await this.create(document);
      return { document, fileId, duplicates: [] };
    }

    const inspected: Array<{
      file: DriveFile;
      raw: string;
      document?: SidequestDocument;
      error?: DataIntegrityError;
    }> = [];
    for (const file of files) {
      const raw = await this.loadRaw(file.id);
      try {
        inspected.push({ file, raw, document: this.parseRaw(raw) });
      } catch (error) {
        inspected.push({
          file,
          raw,
          error:
            error instanceof DataIntegrityError
              ? error
              : new DataIntegrityError("Die Sidequest-Datei ist ungültig.", raw)
        });
      }
    }

    const selected = inspected.find((item) => item.document);
    if (!selected?.document) {
      throw inspected[0].error ?? new DataIntegrityError("Die Sidequest-Datei ist ungültig.", inspected[0].raw);
    }

    return {
      document: selected.document,
      fileId: selected.file.id,
      duplicates: inspected
        .filter((item) => item.file.id !== selected.file.id)
        .map((item) => ({ ...item.file, isValid: Boolean(item.document) }))
    };
  }

  async load(fileId: string): Promise<SidequestDocument> {
    return this.parseRaw(await this.loadRaw(fileId));
  }

  async save(fileId: string, document: SidequestDocument): Promise<void> {
    parseSidequestDocument(document);
    await this.request(
      `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=media`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(document)
      }
    );
  }

  async deleteFiles(fileIds: string[]): Promise<void> {
    for (const fileId of fileIds) {
      await this.request(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
    }
  }
}
