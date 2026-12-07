/** Produces the same key for JSON values that differ only in object member order. */
export function jsonValueKey(value: unknown): string {
  return JSON.stringify(canonical(value)) ?? 'undefined';
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item: unknown): unknown => canonical(item));
  if (!isRecord(value)) return value;

  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key: string): [string, unknown] => [key, canonical(value[key])]),
  );
}

/** @internal Narrows a non-array object so its members can be read by name. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** @internal Freezes a detached JSON tree before sharing it between consumers. */
export function freezeJson<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
  for (const nested of Object.values(value)) freezeJson(nested);
  return Object.freeze(value);
}
