declare const config: {
  relative_path: string;
  csrf_token: string;
};
declare const socket: {
  emit(
    event: string,
    data: unknown,
    callback: (err: { message?: string } | null, result?: unknown) => void
  ): void;
};

declare module "translator" {
  export function translate(text: string): Promise<string>;
}

declare module "alerts" {
  export function success(message: string, timeout?: number): void;
  export function error(message: string | { message: string }, timeout?: number): void;
}
