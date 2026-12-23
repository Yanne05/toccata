/** Seau à jetons : `burst` actions d'un coup, puis `perSecond` en continu. */
export class TokenBucket {
  private tokens: number
  private last: number

  constructor(
    private readonly burst: number,
    private readonly perSecond: number,
    now = Date.now(),
  ) {
    this.tokens = burst
    this.last = now
  }

  private refill(now: number) {
    this.tokens = Math.min(this.burst, this.tokens + (Math.max(0, now - this.last) / 1000) * this.perSecond)
    this.last = now
  }

  take(now = Date.now()): boolean {
    this.refill(now)
    if (this.tokens < 1) return false
    this.tokens--
    return true
  }

  available(now = Date.now()) {
    this.refill(now)
    return this.tokens >= 1
  }

  isFull(now = Date.now()) {
    this.refill(now)
    return this.tokens >= this.burst
  }
}

/** Limiteur par clé (adresse IP). Les clés revenues au repos sont oubliées par `sweep`. */
export class KeyedLimiter {
  private readonly buckets = new Map<string, TokenBucket>()

  constructor(
    private readonly burst: number,
    private readonly perSecond: number,
  ) {}

  private get(key: string) {
    let bucket = this.buckets.get(key)
    if (!bucket) this.buckets.set(key, (bucket = new TokenBucket(this.burst, this.perSecond)))
    return bucket
  }

  take(key: string) {
    return this.get(key).take()
  }

  /** Vérifie la limite sans la consommer. */
  allows(key: string) {
    return this.buckets.get(key)?.available() ?? true
  }

  sweep() {
    for (const [key, bucket] of this.buckets) if (bucket.isFull()) this.buckets.delete(key)
  }
}
