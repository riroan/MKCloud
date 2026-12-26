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

const state = globalThis as unknown as { __mkcloudClosers?: Set<() => void>; __mkcloudClosing?: boolean };
const closers = (state.__mkcloudClosers ??= new Set());

/** 서버가 내려갈 때 부른다. 돌려준 함수로 그만둔다 */
export function onShutdown(close: () => void): () => void {
  if (state.__mkcloudClosing) queueMicrotask(close); // 부른 쪽이 준비를 마친 뒤에: 내려가는 중에 들어온 연결
  closers.add(close);
  return () => closers.delete(close);
}

/** 열려 있는 실시간 연결을 모두 끊는다 — 끝나지 않는 연결이라, 두면 서버가 강제로 꺼질 때까지 기다린다 */
export function closeAll(): void {
  state.__mkcloudClosing = true;
  for (const close of [...closers]) close();
}
