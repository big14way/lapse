import type { NetworkName } from "./view";

/**
 * The wallet connection, through Stellar Wallets Kit. The kit is loaded in the
 * browser the first time it is needed: it draws its own picker and touches
 * `window`, so it must not run on the server.
 */
type Sdk = typeof import("@creit.tech/stellar-wallets-kit/sdk");

const PASSPHRASE: Record<NetworkName, string> = {
  mainnet: "Public Global Stellar Network ; September 2015",
  testnet: "Test SDF Network ; September 2015",
};

let loading: Promise<Sdk["StellarWalletsKit"]> | null = null;

async function kit(network: NetworkName): Promise<Sdk["StellarWalletsKit"]> {
  if (!loading) {
    loading = (async () => {
      const [sdk, types, varial, xbull, albedo, lobstr, rabet, hana] = await Promise.all([
        import("@creit.tech/stellar-wallets-kit/sdk"),
        import("@creit.tech/stellar-wallets-kit/types"),
        import("@creit.tech/stellar-wallets-kit/modules/varial"),
        import("@creit.tech/stellar-wallets-kit/modules/xbull"),
        import("@creit.tech/stellar-wallets-kit/modules/albedo"),
        import("@creit.tech/stellar-wallets-kit/modules/lobstr"),
        import("@creit.tech/stellar-wallets-kit/modules/rabet"),
        import("@creit.tech/stellar-wallets-kit/modules/hana"),
      ]);
      sdk.StellarWalletsKit.init({
        modules: [
          new varial.VarialModule(),
          new xbull.xBullModule(),
          new albedo.AlbedoModule(),
          new lobstr.LobstrModule(),
          new rabet.RabetModule(),
          new hana.HanaModule(),
        ],
        network: PASSPHRASE[network] as (typeof types.Networks)[keyof typeof types.Networks],
      });
      return sdk.StellarWalletsKit;
    })();
    // A failed load must not be remembered, or the button would never work again.
    loading.catch(() => {
      loading = null;
    });
  }
  const ready = await loading;
  ready.setNetwork(PASSPHRASE[network] as Parameters<typeof ready.setNetwork>[0]);
  return ready;
}

/** Opens the wallet picker and returns the chosen account, or null when the picker was closed. */
export async function connectWallet(network: NetworkName): Promise<string | null> {
  const wallets = await kit(network);
  try {
    const { address } = await wallets.authModal();
    return address || null;
  } catch {
    return null;
  }
}

/** The account connected on an earlier visit, when the wallet still remembers it. */
export async function restoreWallet(network: NetworkName): Promise<string | null> {
  try {
    const wallets = await kit(network);
    const { address } = await wallets.getAddress();
    return address || null;
  } catch {
    return null;
  }
}

export async function disconnectWallet(network: NetworkName): Promise<void> {
  try {
    const wallets = await kit(network);
    await wallets.disconnect();
  } catch {
    // Nothing was connected.
  }
}

/** Asks the wallet to sign one transaction. Throws with a readable message when it does not. */
export async function signWithWallet(network: NetworkName, address: string, xdr: string): Promise<string> {
  const wallets = await kit(network);
  try {
    const { signedTxXdr } = await wallets.signTransaction(xdr, {
      networkPassphrase: PASSPHRASE[network],
      address,
    });
    if (!signedTxXdr) throw new Error("empty");
    return signedTxXdr;
  } catch {
    throw new Error(
      `The wallet did not sign. Check it is unlocked, on ${network === "testnet" ? "Testnet" : "Mainnet"}, and try again.`,
    );
  }
}
