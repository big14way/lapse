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
   * interface has one. Null means no such function was found. It does not
   * prove the contract cannot change.
   */
  upgradeFunction: string | null;
}

/** A public function of a contract, as far as the upgrade check needs it. */
export interface FunctionShape {
  name: string;
  /** True when one of its arguments is 32 bytes long, the shape of a Wasm hash. */
  takesHash: boolean;
}

/** Names contracts give the function that replaces their own code. */
const UPGRADE_NAME = /upgrade|update|wasm|migrate|set_code/;

/**
 * Picks the function that replaces a contract's code: one named like an
 * upgrade that also takes a 32-byte argument, which is how the new code's
 * hash is passed. The name alone is not enough (`update` may update a price),
 * and neither is the argument (a 32-byte value may be a salt or a key).
 */
export function findUpgradeFunction(functions: readonly FunctionShape[]): string | null {
  return functions.find((fn) => fn.takesHash && UPGRADE_NAME.test(fn.name))?.name ?? null;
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
    const shapes: FunctionShape[] = contract.Spec.fromWasm(wasm)
      .funcs()
      .map((fn) => ({
        name: fn.name.toString(),
        takesHash: fn.inputs.some(
          (input) => input.type.type === "scSpecTypeBytesN" && input.type.bytesN.n === 32,
        ),
      }))
      .filter((fn) => !fn.name.startsWith("__"))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      id,
      kind: "contract",
      functions: shapes.map((fn) => fn.name),
      upgradeFunction: findUpgradeFunction(shapes),
    };
  } catch {
    // A Stellar Asset Contract or an unreadable Wasm: the interface is unknown.
    return { id, kind: "contract", functions: null, upgradeFunction: null };
  }
}
