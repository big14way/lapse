/** The networks Lapse knows how to read. */
export type NetworkName = "testnet" | "mainnet";

export interface NetworkConfig {
  name: NetworkName;
  passphrase: string;
  rpcUrl: string;
  /** The batch-revoke contract, or null where it is not deployed. */
  batchRevokeId: string | null;
  /** The demo-seed helper contract. Testnet only. */
  demoSeedId: string | null;
  /** Hash of the uploaded ML-DSA account code, hex, or null where it is not uploaded. */
  mlDsaAccountWasmHash: string | null;
}

export const NETWORKS: Record<NetworkName, NetworkConfig> = {
  testnet: {
    name: "testnet",
    passphrase: "Test SDF Network ; September 2015",
    rpcUrl: "https://soroban-testnet.stellar.org",
    batchRevokeId: "CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL",
    demoSeedId: "CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E",
    mlDsaAccountWasmHash: "cb39b879f11f10b175f299bdcb38b4645b7c56df97f81ea01381fc400a29de8c",
  },
  mainnet: {
    name: "mainnet",
    passphrase: "Public Global Stellar Network ; September 2015",
    rpcUrl: "https://mainnet.sorobanrpc.com",
    batchRevokeId: null,
    demoSeedId: null,
    mlDsaAccountWasmHash: null,
  },
};

/** Seconds between ledgers, used only to turn an expiry ledger into an approximate date. */
export const SECONDS_PER_LEDGER = 5;

/** The most keys one `getLedgerEntries` request accepts. */
export const MAX_KEYS_PER_REQUEST = 200;

/** The most allowances one batch-revoke call accepts. Mirrors `MAX_ITEMS` in the contract. */
export const MAX_ITEMS_PER_BATCH = 50;
