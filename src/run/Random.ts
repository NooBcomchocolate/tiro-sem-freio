/** Independent named streams keep draws in one system from shifting the others. */
export class Random {
  private state = 2166136261
  constructor(seed: string, stream: string) {
    for (const c of JSON.stringify([seed, stream]))
      this.state = Math.imul(this.state ^ c.charCodeAt(0), 16777619)
  }
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let x = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]
  }
}
