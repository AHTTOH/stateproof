// Tiny persisted external store: one JSON value in localStorage, shared by every component
// that reads it, updated only through `set`.
import { useSyncExternalStore } from 'react';
import { readJson, writeJson } from './storage';

export interface Store<T> {
  get(): T;
  set(next: T | ((prev: T) => T)): T;
  use(): T;
}

export const persistedStore = <T,>(key: string, initial: () => T): Store<T> => {
  let value: T | null = null;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (value === null) value = readJson<T>(key) ?? initial();
    return value;
  };
  const set = (next: T | ((prev: T) => T)): T => {
    value = typeof next === 'function' ? (next as (prev: T) => T)(get()) : next;
    writeJson(key, value);
    listeners.forEach((l) => l());
    return value;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key) return;
      value = null;
      listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  };
  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
};
