import { DirectoryContact, HomeAssetMaintenance } from '../api/billsDirectory';

const DB_NAME = 'casahub_directory_offline_v1';
const DB_VERSION = 1;
const STORE = 'directory_cache';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDirectoryCache(
  contacts: DirectoryContact[],
  maintenance: HomeAssetMaintenance[]
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({
        key: 'snapshot',
        contacts,
        maintenance,
        updatedAt: Date.now()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore private-mode storage errors
  }
}

export async function loadDirectoryCache(): Promise<{
  contacts: DirectoryContact[];
  maintenance: HomeAssetMaintenance[];
  updatedAt: number | null;
}> {
  try {
    const db = await openDb();
    const record = await new Promise<
      { contacts: DirectoryContact[]; maintenance: HomeAssetMaintenance[]; updatedAt: number } | undefined
    >((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get('snapshot');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return {
      contacts: record?.contacts ?? [],
      maintenance: record?.maintenance ?? [],
      updatedAt: record?.updatedAt ?? null
    };
  } catch {
    return { contacts: [], maintenance: [], updatedAt: null };
  }
}
