/**
 * Names for spender addresses, so a list can say "Circle CCTP" beside
 * `CAE2G5…FTXL`.
 *
 * Lapse does not decide what an address is called. The names come from
 * StellarExpert's public directory, which covers Mainnet, and are saved to a
 * file by `lapse names` so that reading an account needs no extra request.
 * A name is a label someone else published: it says who the address is
 * listed as, not that it is safe.
 */

/** A published name for an address. */
export interface AddressName {
  id: string;
  name: string;
  /** The website the directory lists for it, when it lists one. */
  domain: string | null;
}

/** The saved names of one network, with where and when they were read. */
export interface NameFile {
  source: string;
  readAt: string;
  names: AddressName[];
}

export const DIRECTORY_URL = "https://api.stellar.expert/explorer/directory";

/**
 * Reads one directory answer. Returns null when the answer is not an entry
 * for this address or carries no usable name.
 */
export function parseDirectoryEntry(id: string, body: unknown): AddressName | null {
  if (typeof body !== "object" || body === null) return null;
  const entry = body as { address?: unknown; name?: unknown; domain?: unknown };
  if (entry.address !== id || typeof entry.name !== "string") return null;
  const name = entry.name.replace(/\s+/g, " ").trim();
  if (name === "" || name.length > 80) return null;
  const domain =
    typeof entry.domain === "string" && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(entry.domain)
      ? entry.domain.toLowerCase()
      : null;
  return { id, name, domain };
}

/** Asks the directory for one address. Null when it has no entry. */
export async function fetchName(
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<AddressName | null> {
  const response = await fetcher(`${DIRECTORY_URL}/${id}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`directory answered ${response.status} for ${id}`);
  return parseDirectoryEntry(id, await response.json());
}

/** Asks for each address in turn, with a pause between requests. */
export async function fetchNames(
  ids: readonly string[],
  options: { fetcher?: typeof fetch; pauseMs?: number; onProgress?: (done: number) => void } = {},
): Promise<AddressName[]> {
  const names: AddressName[] = [];
  for (const [i, id] of ids.entries()) {
    const found = await fetchName(id, options.fetcher ?? fetch);
    if (found) names.push(found);
    options.onProgress?.(i + 1);
    if (options.pauseMs && i < ids.length - 1) {
      await new Promise((done) => setTimeout(done, options.pauseMs));
    }
  }
  return names.sort((a, b) => a.id.localeCompare(b.id));
}

/** The names as a lookup by address. */
export function nameIndex(names: readonly AddressName[]): Map<string, AddressName> {
  return new Map(names.map((entry) => [entry.id, entry]));
}
