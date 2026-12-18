/**
 * Small LRU with TTL. Used server-side for the shared *public* response cache
 * only. Responses fetched with a user's token never enter this cache.
 */
export interface CacheEntry<T> {
  value: T;
  etag: string | null;
  /** Fresh until this epoch ms; after that the entry is revalidated with If-None-Match. */
  freshUntil: number;
  /** Removed entirely after this epoch ms. */
  expiresAt: number;
  size: number;
}

export class LruCache<T> {
  private map = new Map<string, CacheEntry<T>>();
  private bytes = 0;

  constructor(
    private readonly maxEntries = 800,
    private readonly maxBytes = 64 * 1024 * 1024,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): CacheEntry<T> | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry;
  }

  isFresh(entry: CacheEntry<T>): boolean {
    return entry.freshUntil > this.now();
  }

  set(key: string, value: T, opts: { etag: string | null; ttlMs: number; staleMs?: number; size: number }): void {
    this.delete(key);
    const now = this.now();
    const entry: CacheEntry<T> = {
      value,
      etag: opts.etag,
      freshUntil: now + opts.ttlMs,
      expiresAt: now + opts.ttlMs + (opts.staleMs ?? 6 * 60 * 60 * 1000),
      size: opts.size,
    };
    if (opts.size > this.maxBytes / 4) return; // never let one response dominate the cache
    this.map.set(key, entry);
    this.bytes += entry.size;
    while (this.map.size > this.maxEntries || this.bytes > this.maxBytes) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.delete(oldest);
    }
  }

  touch(key: string, ttlMs: number): void {
    const entry = this.map.get(key);
    if (entry) entry.freshUntil = this.now() + ttlMs;
  }

  delete(key: string): void {
    const entry = this.map.get(key);
    if (entry) {
      this.bytes -= entry.size;
      this.map.delete(key);
    }
  }

  get size(): number {
    return this.map.size;
  }
}

/** Share one in-flight promise between identical concurrent requests. */
export class InflightDeduper<T> {
  private inflight = new Map<string, Promise<T>>();

  run(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const p = fn().finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  get pending(): number {
    return this.inflight.size;
  }
}
