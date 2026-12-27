import { ProductCategory, ShoppingItem, shoppingApi } from '../api/inventory';

const DB_NAME = 'casahub_offline_v1';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'shopping_snapshot';
const QUEUE_STORE = 'shopping_queue';

export type OfflineShoppingOp =
  | {
      opId?: number;
      type: 'TOGGLE';
      itemId: number;
      checked: boolean;
      createdAt: number;
    }
  | {
      opId?: number;
      type: 'CREATE';
      tempId: number;
      payload: {
        name: string;
        quantity: number;
        unit: string;
        category: ProductCategory;
      };
      createdAt: number;
    }
  | {
      opId?: number;
      type: 'DELETE';
      itemId: number;
      createdAt: number;
    };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'opId', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveShoppingSnapshot(items: ShoppingItem[]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).put({
        key: 'items',
        items,
        updatedAt: Date.now()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage quota or private-mode restrictions cleanly
  }
}

export async function loadShoppingSnapshot(): Promise<{
  items: ShoppingItem[];
  updatedAt: number | null;
}> {
  try {
    const db = await openDb();
    const record = await new Promise<{ items: ShoppingItem[]; updatedAt: number } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
        const req = tx.objectStore(SNAPSHOT_STORE).get('items');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    return {
      items: record?.items ?? [],
      updatedAt: record?.updatedAt ?? null
    };
  } catch {
    return { items: [], updatedAt: null };
  }
}

export async function enqueueShoppingOp(op: OfflineShoppingOp): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).add(op);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listQueuedOps(): Promise<OfflineShoppingOp[]> {
  try {
    const db = await openDb();
    const list = await new Promise<OfflineShoppingOp[]>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineShoppingOp[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list;
  } catch {
    return [];
  }
}

async function deleteQueuedOp(opId: number): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).delete(opId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/**
 * Replays queued offline mutations against the CasaHub API in FIFO order.
 * Returns how many operations synced and how many remain pending.
 */
export async function syncQueuedShoppingOps(): Promise<{ synced: number; remaining: number }> {
  const ops = await listQueuedOps();
  if (ops.length === 0) return { synced: 0, remaining: 0 };

  let synced = 0;
  const tempIdToRealId = new Map<number, number>();

  for (const op of ops) {
    try {
      if (op.type === 'CREATE') {
        const created = await shoppingApi.create({
          name: op.payload.name,
          quantity: op.payload.quantity,
          unit: op.payload.unit,
          category: op.payload.category,
          source: 'MANUAL'
        });
        tempIdToRealId.set(op.tempId, created.id);
      } else if (op.type === 'TOGGLE') {
        const targetId = tempIdToRealId.get(op.itemId) ?? op.itemId;
        if (targetId > 0) {
          await shoppingApi.toggle(targetId, op.checked);
        }
      } else if (op.type === 'DELETE') {
        const targetId = tempIdToRealId.get(op.itemId) ?? op.itemId;
        if (targetId > 0) {
          await shoppingApi.delete(targetId);
        }
      }
      if (op.opId != null) {
        await deleteQueuedOp(op.opId);
      }
      synced++;
    } catch {
      // Stop on first network/server failure to preserve FIFO order
      break;
    }
  }

  const remaining = (await listQueuedOps()).length;
  return { synced, remaining };
}
