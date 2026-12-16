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

const LABEL: Record<NetworkName, string> = { mainnet: "Mainnet", testnet: "Testnet" };

/**
 * The network a signed transaction was signed for by the given account, or
 * null when its signature fits neither. A signature covers the network's
 * passphrase, so one made for Mainnet is refused on Testnet and the reverse.
 * Some wallets cannot be told which network to use (LOBSTR signs for Mainnet).
 */
export async function signedFor(signedXdr: string, address: string): Promise<NetworkName | null> {
  const { Keypair, TransactionBuilder } = await import("@stellar/stellar-sdk");
  const key = Keypair.fromPublicKey(address);
  for (const name of ["mainnet", "testnet"] as const) {
    const transaction = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE[name]);
    const hash = transaction.hash();
    if (transaction.signatures.some((s) => key.verify(hash, s.signature.toBytes()))) return name;
  }
  return null;
}

/** Asks the wallet to sign one transaction. Throws with a readable message when it does not. */
export async function signWithWallet(network: NetworkName, address: string, xdr: string): Promise<string> {
  const wallets = await kit(network);
  let signed: string;
  try {
    const { signedTxXdr } = await wallets.signTransaction(xdr, {
      networkPassphrase: PASSPHRASE[network],
      address,
    });
    if (!signedTxXdr) throw new Error("empty");
    signed = signedTxXdr;
  } catch {
    throw new Error(`The wallet did not sign. Check it is unlocked, on ${LABEL[network]}, and try again.`);
  }
  // Only a signature that is proven to be for the other network stops here: an
  // account with other signers can be valid without its own key having signed.
  const other = await signedFor(signed, address).catch(() => null);
  if (other && other !== network) {
    throw new Error(
      `The wallet signed for ${LABEL[other]}, so ${LABEL[network]} would refuse it. Nothing was sent. ` +
        (network === "testnet"
          ? "LOBSTR signs for Mainnet only: use xBull, Albedo or Varial on Testnet."
          : "Switch the wallet to Mainnet and try again."),
    );
  }
  return signed;
}
