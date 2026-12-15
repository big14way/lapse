import { contract, rpc } from "@stellar/stellar-sdk";

/** What is known about an address that holds an allowance. */
export interface SpenderInfo {
  id: string;
  /** An ordinary account (someone holds its key) or a contract (code decides). */
  kind: "account" | "contract";
  /** The contract's public function names, or null when they could not be read. */
  functions: string[] | null;
  /**
   * The function through which the contract's code can be replaced, when its
   * interface has one. Null means no such function was found by name. It does
   * not prove the contract cannot change.
   */
  upgradeFunction: string | null;
}

/** Function names contracts commonly use to replace their own code. */
const UPGRADE_NAME = /^(upgrade|update)(_wasm|_contract|_code)?$|^set_wasm(_hash)?$/;

/** Picks the function that replaces a contract's code out of its function names. */
export function findUpgradeFunction(functions: readonly string[]): string | null {
  return functions.find((name) => UPGRADE_NAME.test(name)) ?? null;
}

/**
 * Reads what a spender is. For a contract this downloads its Wasm and reads
 * the interface embedded in it, to see whether the code behind the allowance
 * can be replaced later: an allowance to an upgradeable contract is a
 * permission to whatever that contract becomes.
 */
export async function readSpender(server: rpc.Server, id: string): Promise<SpenderInfo> {
  if (!id.startsWith("C")) {
    return { id, kind: "account", functions: null, upgradeFunction: null };
  }
  try {
    const wasm = await server.getContractWasmByContractId(id);
    const functions = contract.Spec.fromWasm(wasm)
      .funcs()
      .map((fn) => fn.name.toString())
      .filter((name) => !name.startsWith("__"))
      .sort();
    return { id, kind: "contract", functions, upgradeFunction: findUpgradeFunction(functions) };
  } catch {
    // A Stellar Asset Contract or an unreadable Wasm: the interface is unknown.
    return { id, kind: "contract", functions: null, upgradeFunction: null };
  }
}
