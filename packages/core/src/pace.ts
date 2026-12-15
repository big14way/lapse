/**
 * Public RPC endpoints refuse a client that sends too much at once. These two
 * helpers keep a read fast without tripping that: a bounded number of
 * requests in flight, and a short wait before trying a refused one again.
 */

/** Runs `task` over `items`, at most `limit` at a time, and returns the results in the items' order. */
export async function inParallel<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new Error("limit must be a positive integer");
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]!, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Runs a request, trying again with a growing pause when it fails. */
export async function withRetries<T>(
  attempts: number,
  request: () => Promise<T>,
  pauseMs = 2000,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * pauseMs));
    }
  }
}
