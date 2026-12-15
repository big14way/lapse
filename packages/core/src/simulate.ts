import { Account, Contract, rpc, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import type { NetworkConfig } from "./networks.js";

/**
 * Source account for read-only simulations. It is the account whose public key
 * is 32 zero bytes. Nothing is ever signed or submitted with it.
 */
const SIMULATION_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

/**
 * Calls a read-only contract function by simulation and returns its result,
 * or null when the call fails (the function is missing, or it traps).
 */
export async function simulateRead(
  server: rpc.Server,
  network: NetworkConfig,
  contractId: string,
  method: string,
  args: xdr.ScVal[] = [],
): Promise<xdr.ScVal | null> {
  const tx = new TransactionBuilder(new Account(SIMULATION_SOURCE, "0"), {
    fee: "100",
    networkPassphrase: network.passphrase,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(60)
    .build();

  const result = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(result)) return null;
  return result.result?.retval ?? null;
}
