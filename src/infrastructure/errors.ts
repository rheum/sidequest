export class DriveError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly reason?: string
  ) {
    super(message);
    this.name = "DriveError";
  }
}

export class DataIntegrityError extends Error {
  constructor(
    message: string,
    public readonly rawData: string,
    public readonly fileName = "sidequests-v1-invalid.json"
  ) {
    super(message);
    this.name = "DataIntegrityError";
  }
}
