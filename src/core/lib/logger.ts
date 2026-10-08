type LogLevel = "info" | "warn" | "error";
type LogMetadata = Readonly<Record<string, unknown>>;

export interface Logger {
  info(message: string, metadata?: LogMetadata): void;
  warn(message: string, metadata?: LogMetadata): void;
  error(message: string, metadata?: LogMetadata): void;
}

const CONSOLE_METHOD_BY_LEVEL: Record<LogLevel, "log" | "warn" | "error"> = {
  info: "log",
  warn: "warn",
  error: "error",
};

const CREDENTIALS_IN_URI_PATTERN = /\/\/[^@\s/]+@/g;

function redactCredentials(text: string): string {
  return text.replace(CREDENTIALS_IN_URI_PATTERN, "//***@");
}

/**
 * Mengubah error apa pun menjadi objek yang aman di-log.
 * Kredensial pada URI (user:password@) disamarkan karena beberapa error
 * driver dapat menyertakan potongan connection string di pesannya.
 */
export function serializeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: redactCredentials(error.message),
      stack: error.stack ? redactCredentials(error.stack) : undefined,
    };
  }

  return { message: redactCredentials(String(error)) };
}

export function createLogger(moduleName: string): Logger {
  const writeLog = (
    level: LogLevel,
    message: string,
    metadata?: LogMetadata,
  ): void => {
    const entry = {
      ...metadata,
      timestamp: new Date().toISOString(),
      level,
      module: moduleName,
      message,
    };

    console[CONSOLE_METHOD_BY_LEVEL[level]](JSON.stringify(entry));
  };

  return {
    info: (message, metadata) => writeLog("info", message, metadata),
    warn: (message, metadata) => writeLog("warn", message, metadata),
    error: (message, metadata) => writeLog("error", message, metadata),
  };
}