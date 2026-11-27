// Build-time and repo-level configuration. Missing values surface as errors, never defaults.
import networks from '../../../../config/networks.json';
import deployments from '../../../../config/deployments.json';

declare const __STATEPROOF_NETWORK__: string;
declare const __STATEPROOF_ZK_ROUTE__: string;

export interface NetworkEndpoints {
  readonly networkId: string;
  readonly indexer: string;
  readonly indexerWS: string;
  readonly explorer: string;
  readonly faucet: string;
}

export const NETWORK: string = __STATEPROOF_NETWORK__;

export const networkEndpoints = (): NetworkEndpoints => {
  const entry = (networks as Record<string, unknown>)[NETWORK] as NetworkEndpoints | undefined;
  if (!entry) throw new Error(`Network ${NETWORK} is not in config/networks.json`);
  return entry;
};

interface DeploymentRecord {
  readonly contractAddress?: string;
  // StateProof contract generation. The v1 record has none; JobProof screens need 2.
  readonly contractVersion?: number;
}

// Address of a StateProof v2 contract on this network, or null when none is deployed yet.
// A v1 record (no contractVersion) is not usable: its circuits and ledger differ.
export const v2ContractAddress = (): string | null => {
  const record = (deployments as Record<string, DeploymentRecord | undefined>)[NETWORK];
  if (!record?.contractAddress || record.contractVersion !== 2) return null;
  return record.contractAddress;
};

export const requireV2ContractAddress = (): string => {
  const address = v2ContractAddress();
  if (address === null) throw new Error(`No StateProof v2 contract is deployed on ${NETWORK} yet (config/deployments.json)`);
  return address;
};

export const zkBaseUrl = (): string => new URL(`${import.meta.env.BASE_URL}${__STATEPROOF_ZK_ROUTE__}/`, window.location.origin).toString();

export const explorerTxUrl = (txHash: string): string => `${networkEndpoints().explorer}/transactions/${txHash}`;
