// 세션이 끊긴 걸 알았을 때(API 가 401) 로그인 화면으로. 클라이언트 상태를 버리도록 전체 새로고침으로 이동.

// 큰 파일을 맡기느라 오래 붙잡혀 있지 않게
const WAIT_MS = 10_000;
let before: (() => Promise<unknown>) | null = null;
let going = false;

/** 떠나기 전에 할 일 — 올리던 파일을 기기에 맡겨 다시 로그인하면 이어 올리게 (use-uploads.ts) */
export function beforeLogin(save: () => Promise<unknown>) {
  before = save;
}

export const goingLogin = () => going;

export function goLogin(): void {
  if (going) return;
  going = true;
  void Promise.race([before?.().catch(() => {}), new Promise((resolve) => setTimeout(resolve, before ? WAIT_MS : 0))]).then(() =>
    // 다시 로그인하면 보던 데로
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?error=session&next=${encodeURIComponent(location.pathname + location.search)}`),
  );
}
