// A value as text, the same whatever order its fields are in. The database doesn't keep the
// order of an object's fields, so a move shown before it was saved and the saved copy of it can
// differ in plain JSON while being the same.
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v,
  );
}

export const sameData = (a: unknown, b: unknown) => a === b || canonical(a) === canonical(b);
