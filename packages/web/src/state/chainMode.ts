// Which chain the product screens talk to. Kept free of contract imports so the app shell
// (shared with the landing page bundle) can show the mode without loading the runtime.
import { v2ContractAddress } from '../app/env';
import { persistedStore } from './store';

export type ChainMode = 'demo' | 'preprod';

export const chainModeStore = persistedStore<ChainMode>('jobproof.mode.v2', () => 'demo');

export const preprodAvailable = (): boolean => v2ContractAddress() !== null;

// Preprod is only selectable when a v2 contract is configured; a stored choice from another
// build falls back to demo.
export const useChainMode = (): ChainMode => {
  const stored = chainModeStore.use();
  return stored === 'preprod' && preprodAvailable() ? 'preprod' : 'demo';
};
