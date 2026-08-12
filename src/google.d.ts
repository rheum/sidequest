export {};

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: GoogleOAuthError) => void;
          }): GoogleTokenClient;
          revoke(token: string, callback?: () => void): void;
        };
      };
    };
  }

  interface GoogleTokenClient {
    requestAccessToken(options?: { prompt?: string }): void;
  }

  interface GoogleTokenResponse {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  }

  interface GoogleOAuthError {
    type?: string;
    message?: string;
  }
}
