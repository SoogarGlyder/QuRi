/* eslint-disable no-console -- file ini satu-satunya tempat yang boleh menulis ke console. */

/**
 * @fileoverview Logger terpusat dan terstruktur (infrastruktur inti).
 *
 * - Production: satu baris JSON per entri (dibaca langsung oleh log Vercel).
 * - Development: format ringkas yang mudah dibaca.
 * - Tidak pernah melempar error: referensi melingkar, BigInt, dan getter yang gagal ditangani.
 * - Field inti (timestamp, level, module, message) tidak bisa ditimpa metadata.
 * - Tanpa API khusus server, sehingga aman diimpor dari Client Component.
 */

export type LogLevel = "info" | "warn" | "error";
export type LogMetadata = Readonly<Record<string, unknown>>;

export interface Logger {
  info(message: string, metadata?: LogMetadata): void;
  warn(message: string, metadata?: LogMetadata): void;
  error(message: string, metadata?: LogMetadata): void;
}

interface LogCore {
  readonly timestamp: string;
  readonly level: LogLevel;
  readonly module: string;
  readonly message: string;
}

const CONSOLE_METHOD_BY_LEVEL: Readonly<Record<LogLevel, "log" | "warn" | "error">> = {
  info: "log",
  warn: "warn",
  error: "error",
};

const REDACTED_PLACEHOLDER = "[REDACTED]";
const CIRCULAR_PLACEHOLDER = "[Circular]";
const MAX_DEPTH_PLACEHOLDER = "[MaxDepth]";
const INVALID_DATE_PLACEHOLDER = "[Invalid Date]";

const CREDENTIALS_IN_URI_PATTERN = /\/\/[^@\s/]+@/g;
const SENSITIVE_KEY_PATTERN =
  /pass(?:word|wd)|secret|token|authorization|cookie|credential|api[-_]?key/i;

const MAX_VALUE_DEPTH = 6;
const MAX_CAUSE_DEPTH = 3;

const TIME_OF_DAY_START = 11;
const TIME_OF_DAY_END = 19;

function isDevelopmentMode(): boolean {
  return process.env.NODE_ENV === "development";
}

function redactCredentials(text: string): string {
  return text.replace(CREDENTIALS_IN_URI_PATTERN, "//***@");
}

/** Hanya string dan objek yang disamarkan; boolean, angka, dan tanggal tetap berguna sebagai jejak audit. */
function shouldRedact(key: string, value: unknown): boolean {
  if (!SENSITIVE_KEY_PATTERN.test(key)) return false;

  return (
    typeof value === "string" ||
    (typeof value === "object" && value !== null && !(value instanceof Date))
  );
}

/** ObjectId, dokumen Mongoose, dan URL menyediakan bentuk JSON sendiri. */
function hasToJson(value: object): value is { toJSON: () => unknown } {
  return "toJSON" in value && typeof value.toJSON === "function";
}

function readErrorCode(error: Error): string | number | undefined {
  if (!("code" in error)) return undefined;

  const { code } = error;
  return typeof code === "string" || typeof code === "number" ? code : undefined;
}

function sanitizeEntries(
  source: object,
  ancestors: readonly object[],
  depth: number,
): Record<string, unknown> {
  const nextAncestors = [...ancestors, source];

  return Object.fromEntries(
    Object.entries(source).map(([key, entry]): [string, unknown] => [
      key,
      shouldRedact(key, entry)
        ? REDACTED_PLACEHOLDER
        : sanitizeValue(entry, nextAncestors, depth + 1),
    ]),
  );
}

function sanitizeValue(
  value: unknown,
  ancestors: readonly object[],
  depth: number,
): unknown {
  if (typeof value === "string") return redactCredentials(value);
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "function" || typeof value === "symbol") {
    return `[${typeof value}]`;
  }
  if (typeof value !== "object" || value === null) return value;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? INVALID_DATE_PLACEHOLDER : value.toISOString();
  }
  if (value instanceof Error) return serializeError(value);
  if (ancestors.includes(value)) return CIRCULAR_PLACEHOLDER;
  if (depth >= MAX_VALUE_DEPTH) return MAX_DEPTH_PLACEHOLDER;

  if (Array.isArray(value)) {
    const nextAncestors = [...ancestors, value];
    return value.map((item) => sanitizeValue(item, nextAncestors, depth + 1));
  }

  if (hasToJson(value)) {
    return sanitizeValue(value.toJSON(), [...ancestors, value], depth + 1);
  }

  return sanitizeEntries(value, ancestors, depth);
}

/**
 * Mengubah error apa pun menjadi objek yang aman di-log, termasuk rantai `cause`.
 * Kredensial pada URI (user:password@) disamarkan karena error driver dapat memuat
 * potongan connection string. Hasilnya untuk log, jangan dikirim ke klien.
 */
export function serializeError(
  error: unknown,
  causeDepth: number = 0,
): Record<string, unknown> {
  if (!(error instanceof Error)) {
    return {
      message: "A non-Error value was thrown.",
      value: sanitizeValue(error, [], 0),
    };
  }

  const code = readErrorCode(error);

  return {
    name: error.name,
    message: redactCredentials(error.message),
    ...(code !== undefined && { code }),
    stack: error.stack === undefined ? undefined : redactCredentials(error.stack),
    ...(error.cause !== undefined &&
      causeDepth < MAX_CAUSE_DEPTH && {
        cause: serializeError(error.cause, causeDepth + 1),
      }),
  };
}

function formatDevelopmentLine(
  core: LogCore,
  metadata: Record<string, unknown>,
): string {
  const timeOfDay = core.timestamp.slice(TIME_OF_DAY_START, TIME_OF_DAY_END);
  const metadataBlock =
    Object.keys(metadata).length > 0 ? `\n${JSON.stringify(metadata, null, 2)}` : "";

  return `${timeOfDay} [${core.level.toUpperCase()}] [${core.module}] ${core.message}${metadataBlock}`;
}

function writeFallbackLine(level: LogLevel, moduleName: string): void {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "error",
      module: "logger",
      message: "Failed to serialize a log entry.",
      originalLevel: level,
      originalModule: moduleName,
    }),
  );
}

function writeLog(
  level: LogLevel,
  moduleName: string,
  message: string,
  metadata?: LogMetadata,
): void {
  try {
    const core: LogCore = {
      timestamp: new Date().toISOString(),
      level,
      module: moduleName,
      message: redactCredentials(message),
    };
    const safeMetadata: Record<string, unknown> =
      metadata === undefined ? {} : sanitizeEntries(metadata, [], 0);

    // `core` ditulis dua kali: yang pertama menjaga urutan kunci (inti di depan),
    // yang terakhir menjamin nilainya tidak bisa ditimpa metadata.
    const line = isDevelopmentMode()
      ? formatDevelopmentLine(core, safeMetadata)
      : JSON.stringify({ ...core, ...safeMetadata, ...core });

    console[CONSOLE_METHOD_BY_LEVEL[level]](line);
  } catch {
    writeFallbackLine(level, moduleName);
  }
}

/**
 * Membuat logger untuk satu modul/file.
 *
 * @example
 * const logger = createLogger("login.service");
 * logger.error("Login flow failed.", { error: serializeError(error) });
 */
export function createLogger(moduleName: string): Logger {
  return {
    info: (message, metadata) => writeLog("info", moduleName, message, metadata),
    warn: (message, metadata) => writeLog("warn", moduleName, message, metadata),
    error: (message, metadata) => writeLog("error", moduleName, message, metadata),
  };
}