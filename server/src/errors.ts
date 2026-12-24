export interface AppErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly headers?: Record<string, string>;

  constructor(status: number, code: string, message: string, headers?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export function errorBody(code: string, message: string): AppErrorBody {
  return { error: { code, message } };
}
