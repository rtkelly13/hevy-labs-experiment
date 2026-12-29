import type { GymSpec } from './schema';
import { parseGymSpec } from './schema';

const STORAGE_KEY = 'hevy_labs_custom_gyms_v1';
const CHANGE_EVENT = 'hevy-labs-custom-gyms-change';
const EMPTY_GYMS: readonly GymSpec[] = [];

let cachedRaw: string | null = null;
let cachedParsed: readonly GymSpec[] = EMPTY_GYMS;

export function loadSavedGyms(): GymSpec[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      window.localStorage.removeItem(STORAGE_KEY);
      cachedRaw = null;
      cachedParsed = EMPTY_GYMS;
      return [];
    }

    const valid: GymSpec[] = [];
    let hadInvalid = false;
    for (const item of parsed) {
      const result = parseGymSpec(item);
      if (result.ok) {
        valid.push(result.gym);
      } else {
        hadInvalid = true;
      }
    }

    // Prune stale non-0.1-beta entries so reload never replays incompatible layouts.
    if (hadInvalid) {
      try {
        if (valid.length === 0) {
          window.localStorage.removeItem(STORAGE_KEY);
          cachedRaw = null;
        } else {
          const cleaned = JSON.stringify(valid);
          window.localStorage.setItem(STORAGE_KEY, cleaned);
          cachedRaw = cleaned;
        }
      } catch {
        // Ignore storage write errors in restricted environments.
      }
    }

    return valid;
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      cachedRaw = null;
      cachedParsed = EMPTY_GYMS;
    } catch {
      // Ignore storage cleanup errors.
    }
    return [];
  }
}

export function getSavedGymsSnapshot(): readonly GymSpec[] {
  if (typeof window === 'undefined') return EMPTY_GYMS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedParsed;
    }
    const loaded = loadSavedGyms();
    cachedRaw = window.localStorage.getItem(STORAGE_KEY);
    cachedParsed = loaded.length === 0 ? EMPTY_GYMS : loaded;
    return cachedParsed;
  } catch {
    return EMPTY_GYMS;
  }
}

export function getServerSavedGymsSnapshot(): readonly GymSpec[] {
  return EMPTY_GYMS;
}

export function subscribeSavedGyms(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onStoreChange();
  window.addEventListener('storage', handler);
  window.addEventListener(CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(CHANGE_EVENT, handler);
  };
}

function notifyChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

export function saveCustomGym(gym: GymSpec): GymSpec[] {
  const existing = loadSavedGyms().filter((item) => item.id !== gym.id);
  const next = [{ ...gym, updatedAt: new Date().toISOString() }, ...existing];
  if (typeof window !== 'undefined') {
    try {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedParsed = next;
      notifyChange();
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  }
  return next;
}

export function deleteCustomGym(gymId: string): GymSpec[] {
  const next = loadSavedGyms().filter((item) => item.id !== gymId);
  if (typeof window !== 'undefined') {
    try {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedParsed = next;
      notifyChange();
    } catch {
      // Ignore storage errors.
    }
  }
  return next;
}
