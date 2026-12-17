// Tiny key-value store.
// - With UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN: Upstash Redis (free tier), kept forever.
// - Without them: memory only. Fine for local dev; on Vercel it resets when the server sleeps.
// Docs: https://upstash.com/docs/redis/features/restapi


const URL = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

export const storeIsPersistent = Boolean(URL && TOKEN);

const mem = new Map<string, string[] | string | number>();

/** Run one Redis command, e.g. ["LPUSH", "key", "value"]. */
async function redis(cmd: (string | number)[]): Promise<unknown> {
  const res = await fetch(URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}`);
  const data = (await res.json()) as { result?: unknown };
  return data.result;
}

/** Add to the front of a list and keep only the newest `max` items. */
export async function pushList(key: string, value: unknown, max = 200): Promise<void> {
  const text = JSON.stringify(value);
  try {
    if (storeIsPersistent) {
      await redis(["LPUSH", key, text]);
      await redis(["LTRIM", key, 0, max - 1]);
      return;
    }
  } catch (e) {
    console.error("store.pushList:", e instanceof Error ? e.message : e);
  }
  const list = (mem.get(key) as string[] | undefined) ?? [];
  mem.set(key, [text, ...list].slice(0, max));
}

export async function readList<T>(key: string, max = 200): Promise<T[]> {
  try {
    if (storeIsPersistent) {
      const items = (await redis(["LRANGE", key, 0, max - 1])) as string[] | null;
      return (items ?? []).map((s) => JSON.parse(s) as T);
    }
  } catch (e) {
    console.error("store.readList:", e instanceof Error ? e.message : e);
  }
  return ((mem.get(key) as string[] | undefined) ?? []).slice(0, max).map((s) => JSON.parse(s) as T);
}

/** Add 1 to a counter inside a hash, e.g. tool usage counts. */
export async function bump(hash: string, field: string): Promise<void> {
  try {
    if (storeIsPersistent) {
      await redis(["HINCRBY", hash, field, 1]);
      return;
    }
  } catch (e) {
    console.error("store.bump:", e instanceof Error ? e.message : e);
  }
  const key = `${hash}:${field}`;
  mem.set(key, ((mem.get(key) as number | undefined) ?? 0) + 1);
}

export async function readCounts(hash: string): Promise<Record<string, number>> {
  try {
    if (storeIsPersistent) {
      const flat = ((await redis(["HGETALL", hash])) as string[] | null) ?? [];
      const out: Record<string, number> = {};
      for (let i = 0; i < flat.length; i += 2) out[flat[i]] = Number(flat[i + 1]);
      return out;
    }
  } catch (e) {
    console.error("store.readCounts:", e instanceof Error ? e.message : e);
  }
  const out: Record<string, number> = {};
  for (const [k, v] of mem) if (k.startsWith(`${hash}:`)) out[k.slice(hash.length + 1)] = v as number;
  return out;
}

export async function clearList(key: string): Promise<void> {
  try {
    if (storeIsPersistent) {
      await redis(["DEL", key]);
      return;
    }
  } catch (e) {
    console.error("store.clearList:", e instanceof Error ? e.message : e);
  }
  mem.delete(key);
}
