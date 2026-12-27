export type Entry = { id: string; name: string; total: number; received: number };

export const manualKey = (user: string, workspace: string) => `receivables:manual:${user}:${workspace}`;

export function readEntries(scope: string): Entry[] | null {
  try {
    const rows = JSON.parse(localStorage.getItem(scope) ?? '[]');
    if (
      Array.isArray(rows) &&
      rows.every(
        (row) =>
          typeof row.id === 'string' &&
          typeof row.name === 'string' &&
          Number.isSafeInteger(row.total) &&
          Number.isSafeInteger(row.received) &&
          row.total > 0 &&
          row.received >= 0 &&
          row.received <= row.total,
      )
    )
      return rows;
  } catch {
    /* Keep existing storage intact if unavailable or malformed. */
  }
  return null;
}
