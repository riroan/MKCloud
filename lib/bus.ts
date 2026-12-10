// 변경 알림 버스 (메모리). 목록이 바뀌면 그 사용자의 열려 있는 화면들(SSE, /api/events)에 바로 알린다.
// 단일 인스턴스 전제 (replicas: 1) — 여러 pod 로 늘리면 Redis pub/sub 같은 공유 통로가 필요.
// 라우트마다 모듈이 따로 묶여도 하나만 쓰이도록 globalThis 에 둔다.

type Listener = () => void;

const store = globalThis as unknown as { __mkcloudBus?: Map<number, Set<Listener>> };
const listeners = (store.__mkcloudBus ??= new Map());

export function subscribe(userId: number, listener: Listener): () => void {
  const set = listeners.get(userId) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(userId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(userId);
  };
}

export function publish(userId: number): void {
  for (const listener of listeners.get(userId) ?? []) {
    try {
      listener();
    } catch {
      // 끊긴 연결 — 구독 해제는 연결 쪽에서 한다
    }
  }
}
