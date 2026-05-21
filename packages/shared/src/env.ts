/** Read env with a default; throws if required and missing. */
export function env(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined || value === "") {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export function envOptional(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}
