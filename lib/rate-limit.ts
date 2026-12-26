// 메모리 기반 고정 윈도우 rate limiter.
// 단일 인스턴스 전제 (replicas: 1) — 여러 pod 로 늘리면 Redis 등 공유 저장소 필요.
// pod 재시작 시 초기화되지만 무차별 대입을 늦추는 목적엔 충분.

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function sweep(now: number) {
  // 오래된 키 정리 — 맵이 무한히 커지지 않게 (가끔만).
  if (buckets.size < 1000) return;
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

export function rateLimitStatus(key: string, limit: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) return { limited: false, retryAfterMs: 0 };
  return { limited: b.count >= limit, retryAfterMs: b.resetAt - now };
}

export function rateLimitHit(key: string, windowMs: number, now = Date.now()) {
  sweep(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    b.count += 1;
  }
}

/** 맞는 것으로 밝혀진 시도를 도로 뺀다. 확인하기 전에 먼저 세어야 한꺼번에 보낸 것들이 다 통과하지 않는다 */
export function rateLimitUndo(key: string) {
  const b = buckets.get(key);
  if (b) b.count -= 1;
}

export function rateLimitReset(key: string) {
  buckets.delete(key);
}
