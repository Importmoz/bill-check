import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncWarehouseUpdatesToBackend } from './warehouseApi';

const OFFLINE_QUEUE_KEY = 'billcheck_warehouse_offline_queue_v1';

export async function getOfflineQueue() {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

export async function enqueueOfflineOperation(op) {
  const queue = await getOfflineQueue();
  queue.push({
    id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    ...op
  });
  await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  return queue.length;
}

export async function flushOfflineQueue() {
  const queue = await getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;

  for (const op of queue) {
    try {
      await syncWarehouseUpdatesToBackend(op.payload);
      synced += 1;
    } catch (err) {
      remaining.push({ ...op, lastError: err.message });
    }
  }

  await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  return { synced, remaining: remaining.length };
}
