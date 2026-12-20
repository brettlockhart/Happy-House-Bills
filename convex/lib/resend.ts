const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM_EMAIL = "noreply@tallyduo.com";
const DEFAULT_MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 250;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_PROVIDER_MESSAGE_LENGTH = 200;
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export interface ResendEmailArgs {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
  headers?: Record<string, string>;
}

export interface ResendSendOptions {
  maxAttempts?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
}

export interface ResendSendSuccess {
  ok: true;
  id: string;
}

export interface ResendSendFailure {
  ok: false;
  status: number;
  name: string;
  message: string;
  retryable: boolean;
}

export type ResendSendResult = ResendSendSuccess | ResendSendFailure;

interface ResendErrorBody {
  name?: string;
  message?: string;
}

export function isRetryableResendStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

async function readResponseBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function wait(ms: number): Promise<void> {
  if (typeof setTimeout !== "function") return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function sanitizeResendMessage(message: string): string {
  const redacted = message.replace(EMAIL_PATTERN, "[redacted]");
  return redacted.length > MAX_PROVIDER_MESSAGE_LENGTH
    ? `${redacted.slice(0, MAX_PROVIDER_MESSAGE_LENGTH - 3)}...`
    : redacted;
}

function getErrorName(error: unknown): string {
  if (error instanceof Error) return error.name;
  if (typeof error === "object" && error !== null && "name" in error) {
    const name = (error as { name?: unknown }).name;
    return typeof name === "string" ? name : "";
  }
  return "";
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown network error";
}

async function sendOnce(
  key: string,
  args: ResendEmailArgs,
  timeoutMs: number,
): Promise<ResendSendResult> {
  const controller = typeof AbortController === "function" ? new AbortController() : undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  if (controller && typeof setTimeout === "function" && timeoutMs > 0) {
    timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  }

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: args.from || process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL,
        to: args.to,
        subject: args.subject,
        html: args.html,
        ...(args.headers ? { headers: args.headers } : {}),
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!response.ok) {
      const body = (await readResponseBody(response)) as ResendErrorBody;
      return {
        ok: false,
        status: response.status,
        name: body.name || "resend_error",
        message: sanitizeResendMessage(
          body.message || response.statusText || `HTTP ${response.status}`,
        ),
        retryable: isRetryableResendStatus(response.status),
      };
    }

    const body = (await readResponseBody(response)) as { id?: string };
    return { ok: true, id: typeof body.id === "string" ? body.id : "" };
  } catch (error) {
    const errorName = getErrorName(error);
    const timedOut = errorName === "AbortError" || errorName === "TimeoutError";
    return {
      ok: false,
      status: 0,
      name: timedOut ? "timeout_error" : "network_error",
      message: timedOut ? "Resend request timed out" : getErrorMessage(error),
      retryable: true,
    };
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export async function sendResendEmail(
  args: ResendEmailArgs,
  options: ResendSendOptions = {},
): Promise<ResendSendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    return {
      ok: false,
      status: 0,
      name: "config_error",
      message: "RESEND_API_KEY not configured",
      retryable: false,
    };
  }

  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let result = await sendOnce(key, args, timeoutMs);

  for (let attempt = 1; attempt < maxAttempts && !result.ok && result.retryable; attempt++) {
    await wait(retryDelayMs);
    result = await sendOnce(key, args, timeoutMs);
  }

  return result;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local.slice(0, 1)}***@${domain}`;
}

export function logResendFailure(
  flow: string,
  result: ResendSendFailure,
  context: { userId?: string; email?: string } = {},
): void {
  console.error("[email] Resend send failed", {
    flow,
    status: result.status,
    name: result.name,
    message: sanitizeResendMessage(result.message),
    retryable: result.retryable,
    ...(context.userId ? { userId: context.userId } : {}),
    ...(context.email ? { email: maskEmail(context.email) } : {}),
  });
}
