type Level = "debug" | "info" | "warn" | "error";

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel: Level = (process.env.LOG_LEVEL as Level) || "info";

function write(level: Level, msg: string, fields: Record<string, unknown>) {
  if (order[level] < order[minLevel]) return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg,
    ...fields,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export interface Logger {
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

/** Structured JSON logger. Fields are merged into every line. */
export function createLogger(base: Record<string, unknown> = {}): Logger {
  return {
    debug: (m, f = {}) => write("debug", m, { ...base, ...f }),
    info: (m, f = {}) => write("info", m, { ...base, ...f }),
    warn: (m, f = {}) => write("warn", m, { ...base, ...f }),
    error: (m, f = {}) => write("error", m, { ...base, ...f }),
    child: (f) => createLogger({ ...base, ...f }),
  };
}

export const logger = createLogger({ app: "grocery-compare" });
