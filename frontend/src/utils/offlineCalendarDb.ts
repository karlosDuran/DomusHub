import { CalendarFeedItem, CalendarSchedule } from '../api/calendarMeals';

const DB_NAME = 'casahub_calendar_offline_v1';
const DB_VERSION = 1;
const STORE = 'calendar_cache';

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

export async function saveCalendarCache(
  feed: CalendarFeedItem[],
  schedules: CalendarSchedule[],
  rangeStart: string,
  rangeEnd: string
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({
        key: 'snapshot',
        feed,
        schedules,
        rangeStart,
        rangeEnd,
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

export async function loadCalendarCache(): Promise<{
  feed: CalendarFeedItem[];
  schedules: CalendarSchedule[];
  rangeStart: string | null;
  rangeEnd: string | null;
  updatedAt: number | null;
}> {
  try {
    const db = await openDb();
    const record = await new Promise<
      | {
          feed: CalendarFeedItem[];
          schedules: CalendarSchedule[];
          rangeStart: string;
          rangeEnd: string;
          updatedAt: number;
        }
      | undefined
    >((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get('snapshot');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return {
      feed: record?.feed ?? [],
      schedules: record?.schedules ?? [],
      rangeStart: record?.rangeStart ?? null,
      rangeEnd: record?.rangeEnd ?? null,
      updatedAt: record?.updatedAt ?? null
    };
  } catch {
    return { feed: [], schedules: [], rangeStart: null, rangeEnd: null, updatedAt: null };
  }
}
