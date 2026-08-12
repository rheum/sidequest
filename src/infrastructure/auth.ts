import type { AccountInfo } from "../domain/types";
import { DriveError } from "./errors";

const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";

export interface AuthSession {
  accessToken: string;
  account: AccountInfo;
}

export interface AuthProvider {
  connect(forceConsent?: boolean): Promise<AuthSession>;
  disconnect(): Promise<void>;
  getAccessToken(): string | null;
}

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts.oauth2) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_SCRIPT_URL}"]`);
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Google-Anmeldung konnte nicht geladen werden.")), {
        once: true
      });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GOOGLE_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google-Anmeldung konnte nicht geladen werden."));
    document.head.append(script);
  });
}

async function fetchAccount(accessToken: string): Promise<AccountInfo> {
  const response = await fetch(
    "https://www.googleapis.com/drive/v3/about?fields=user(permissionId,displayName)",
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!response.ok) {
    throw new DriveError("Das Google-Konto konnte nicht gelesen werden.", response.status);
  }
  const body = (await response.json()) as {
    user?: { permissionId?: string; displayName?: string };
  };
  if (!body.user?.permissionId) {
    throw new DriveError("Google Drive hat keine eindeutige Konto-ID geliefert.");
  }
  return {
    permissionId: body.user.permissionId,
    displayName: body.user.displayName?.trim() || "Google-Konto"
  };
}

export class GoogleAuthProvider implements AuthProvider {
  private accessToken: string | null = null;

  constructor(private readonly clientId: string) {}

  getAccessToken(): string | null {
    return this.accessToken;
  }

  async connect(forceConsent = false): Promise<AuthSession> {
    if (!this.clientId) {
      throw new Error(
        "Die Google-Client-ID fehlt. Hinterlege VITE_GOOGLE_CLIENT_ID in der Umgebung."
      );
    }
    if (!navigator.onLine) {
      throw new Error("Für die Verbindung mit Google Drive brauchst du eine Internetverbindung.");
    }

    await loadGoogleIdentityScript();
    const google = window.google;
    if (!google) throw new Error("Google-Anmeldung ist nicht verfügbar.");

    const token = await new Promise<string>((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: DRIVE_SCOPE,
        callback: (response) => {
          if (response.error || !response.access_token) {
            reject(new Error(response.error_description || "Google-Anmeldung wurde abgebrochen."));
            return;
          }
          resolve(response.access_token);
        },
        error_callback: (error) => {
          if (error.type === "popup_closed") {
            reject(
              new Error(
                "Das Google-Anmeldefenster wurde geschlossen. Öffne Sidequest zum Testen in Chrome, Safari oder Firefox statt im eingebetteten Vorschaufenster."
              )
            );
            return;
          }
          reject(new Error(error.message || "Google-Anmeldung fehlgeschlagen."));
        }
      });
      client.requestAccessToken({ prompt: forceConsent ? "consent" : "" });
    });

    this.accessToken = token;
    try {
      const account = await fetchAccount(token);
      return { accessToken: token, account };
    } catch (error) {
      this.accessToken = null;
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    const token = this.accessToken;
    this.accessToken = null;
    const google = window.google;
    if (!token || !google) return;
    await new Promise<void>((resolve) => google.accounts.oauth2.revoke(token, resolve));
  }
}
