/** Reads the list called `key` from a model's JSON reply. Throws a message the model can act on. */
export function readReplyList(text: string, key: string): unknown[] {
  const value = extractJson(text);
  const list = isRecord(value) ? value[key] : undefined;
  if (!Array.isArray(list)) throw new Error(`Model reply JSON did not match {"${key}":[...]}.`);
  return list;
}

/** Reads the JSON object in a model's reply. Throws a message the model can act on. */
export function readReplyObject(text: string): Record<string, unknown> {
  const value = extractJson(text);
  if (!isRecord(value)) throw new Error('Model reply did not contain a JSON object.');
  return value;
}

/** Reads a tab id, which models sometimes send as text. */
export function asId(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^[0-9]+$/.test(value)) return Number(value);
  return undefined;
}

/** Whether a value is a plain object, so its fields can be checked. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether a value is text with something in it. */
export function isFilledText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const source = fenced?.[1] ?? text;
  const start = source.indexOf('{');
  const end = source.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error('Model reply did not contain a JSON object.');
  }
  try {
    return JSON.parse(source.slice(start, end + 1));
  } catch {
    throw new Error('Model reply did not contain a JSON object.');
  }
}
