// 올리는 동안 화면이 저절로 꺼지지 않게 한다. 아이폰은 화면이 꺼지면 앱을 멈춰서 큰 영상이 올라가다 만다.
let wanted = false;
let lock: WakeLockSentinel | null = null;
let asking = false;

async function sync() {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
  if (!wanted) {
    const held = lock;
    lock = null;
    void held?.release().catch(() => {});
    return;
  }
  if (lock || asking || document.visibilityState !== "visible") return;
  asking = true;
  try {
    const got = await navigator.wakeLock.request("screen");
    lock = got;
    // 다른 앱으로 가면 시스템이 풀어 버린다 — 돌아오면 다시 건다
    got.addEventListener("release", () => {
      if (lock === got) lock = null;
    });
  } catch {
    // 저전력 모드 등에서는 거절될 수 있다 — 화면이 꺼져도 돌아오면 이어 올린다
  } finally {
    asking = false;
  }
  // 허락을 기다리는 사이 다 끝났을 수 있다
  if (!wanted) void sync();
}

export function keepAwake(on: boolean) {
  if (wanted === on) return;
  wanted = on;
  if (on) document.addEventListener("visibilitychange", sync);
  else document.removeEventListener("visibilitychange", sync);
  void sync();
}
