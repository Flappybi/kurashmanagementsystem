type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type SavedValues = Record<string, string | null>;
const journalKey = 'kurash_pending_change';

function restore(storage: StorageAccess, before: SavedValues) {
  for (const [key, value] of Object.entries(before)) {
    if (value === null) storage.removeItem(key); else storage.setItem(key, value);
  }
  storage.removeItem(journalKey);
}

export function recoverStorageChange(storage: StorageAccess): SavedValues | undefined {
  const raw = storage.getItem(journalKey);
  if (!raw) return undefined;
  const before = JSON.parse(raw) as SavedValues;
  const allowed = ['kurash_events', 'kurash_athletes', 'kurash_drawings'];
  if (!before || typeof before !== 'object' || Array.isArray(before) || Object.keys(before).some(k => !allowed.includes(k)) || Object.values(before).some(v => v !== null && typeof v !== 'string')) throw new Error('Invalid recovery data');
  try { restore(storage, before); return undefined; } catch { return before; }
}

// Keep previous values until all deletion writes finish, so a failed or
// interrupted deletion can be rolled back instead of leaving orphaned data.
export function persistStorageBatch(storage: StorageAccess, changes: Record<string, unknown>) {
  if (storage.getItem(journalKey)) throw new Error('Pulihkan perubahan sebelumnya dengan memuat ulang aplikasi.');
  const before: SavedValues = Object.fromEntries(Object.keys(changes).map(key => [key, storage.getItem(key)]));
  storage.setItem(journalKey, JSON.stringify(before));
  try {
    for (const [key, value] of Object.entries(changes)) storage.setItem(key, JSON.stringify(value));
    storage.removeItem(journalKey);
  } catch (error) {
    try { restore(storage, before); } catch { /* Recovery journal remains available. */ }
    throw error;
  }
}
