// The demo-mode chain every screen shares: one in-page StateProof ledger per browser, kept in
// localStorage so a request made on /company can be answered on /me and read on /r/:id.
// Only the public ledger state is stored; call history (which holds witness values) is not.
import { useSyncExternalStore } from 'react';
import { labelToBytes32, publicKeyFromJson } from '@stateproof/core';
import { LocalChain } from '../engine/chain';
import { DEMO_ISSUERS } from '../engine/demoData';
import { bootstrapDemoChain } from '../engine/world';
import { readJson, writeJson, removeKey } from './storage';

const KEY = 'jobproof.chain.v2';

interface Stored {
  readonly address: string;
  readonly state: string;
  readonly createdAt: string;
}

const toBase64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// A stored chain is reused only if it still has every demo issuer with the same key; otherwise
// (regenerated demo data, recompiled contract) a fresh one is deployed.
const matchesDemoData = (chain: LocalChain): boolean => {
  const state = chain.getLedger();
  return DEMO_ISSUERS.every((issuer) => {
    const id = labelToBytes32(issuer.id);
    if (!state.issuers.member(id)) return false;
    const key = publicKeyFromJson(issuer.publicKey);
    const record = state.issuers.lookup(id);
    return record.publicKey.x === key.x && record.publicKey.y === key.y;
  });
};

let chain: LocalChain | null = null;
let createdAt = '';
let version = 0;
const listeners = new Set<() => void>();

const persist = (): void => {
  if (chain === null) return;
  writeJson<Stored>(KEY, { address: chain.address, state: toBase64(chain.serialize()), createdAt });
};

const load = (): LocalChain => {
  const stored = readJson<Stored>(KEY);
  if (stored !== null) {
    try {
      const restored = LocalChain.restore(fromBase64(stored.state), stored.address);
      if (matchesDemoData(restored)) {
        createdAt = stored.createdAt;
        return restored;
      }
    } catch {
      // Unreadable or from another contract build: start over below.
    }
  }
  const fresh = bootstrapDemoChain();
  createdAt = new Date().toISOString();
  chain = fresh;
  persist();
  return fresh;
};

export const demoChain = (): LocalChain => {
  if (chain === null) chain = load();
  return chain;
};

export const demoChainCreatedAt = (): string => {
  demoChain();
  return createdAt;
};

// Call after every accepted circuit call: stores the ledger and re-renders subscribers.
export const commitDemoChain = (): void => {
  persist();
  version++;
  listeners.forEach((l) => l());
};

export const resetDemoChain = (): void => {
  removeKey(KEY);
  chain = null;
  demoChain();
  commitDemoChain();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    chain = null;
    version++;
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
};

// Re-renders when the demo ledger changes (in this tab or another tab of the same browser).
export const useDemoChainVersion = (): number => useSyncExternalStore(subscribe, () => version);
