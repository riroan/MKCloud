// Next 는 화면 데이터(RSC)를 받다가 연결이 끊기면 페이지를 통째로 다시 연다. 이동 중인 폰에서는 그때마다
// 보던 자리·올리던 파일이 날아간다. 그래서 그 요청만은 실패로 넘기지 않고, 연결이 돌아올 때까지 기다렸다 다시 받는다.

const RETRY_MS = 2_000;
// 서버를 새로 띄우는 동안 앞단이 주는 응답
const DOWN = new Set([502, 503, 504]);
// 서버가 화면을 그리다 실패하면(DB 가 잠깐 안 되는 등) 200 으로 오되 본문에 이런 줄이 섞인다.
// 그대로 넘기면 보던 화면이 오류 화면으로 바뀐다. redirect·404 는 digest 가 숫자가 아니라 걸리지 않는다.
const FAILED = /^[0-9a-f]*:E\{"digest":"\d+"/m;
// 잠깐이 아니면 오류 화면(app/error.tsx)에 맡긴다
const MAX_FAILED = 5;

/** 화면 데이터 요청인지. 미리 받기(prefetch)는 실패해도 화면에 영향이 없으니 그대로 둔다 */
export function isPageData(init?: RequestInit): boolean {
  const headers = new Headers(init?.headers);
  return headers.has("rsc") && !headers.has("next-router-prefetch") && !headers.has("next-router-segment-prefetch");
}

/** 본문까지 다 받는다 — 받는 도중에 끊긴 것도 실패로 잡아 다시 받게 */
async function whole(res: Response): Promise<{ res: Response; failed: boolean }> {
  if (!res.body) return { res, failed: false };
  const body = await res.arrayBuffer();
  const copy = new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  // 새로 만든 응답에는 주소가 없는데, Next 는 이 둘로 어디로 옮겨졌는지 안다
  Object.defineProperties(copy, { url: { value: res.url }, redirected: { value: res.redirected } });
  return { res: copy, failed: FAILED.test(new TextDecoder().decode(body)) };
}

export function steady(fetcher: typeof fetch, wait: (signal?: AbortSignal | null) => Promise<void>): typeof fetch {
  return async (input, init) => {
    if (!isPageData(init)) return fetcher(input, init);
    for (let failures = 0; ; ) {
      try {
        const res = await fetcher(input, init);
        if (!DOWN.has(res.status)) {
          const got = await whole(res);
          if (!got.failed || ++failures >= MAX_FAILED) return got.res;
        }
      } catch (e) {
        // 연결 실패만 TypeError 로 온다. 취소(AbortError) 등은 그대로 알린다
        if (!(e instanceof TypeError)) throw e;
      }
      await wait(init?.signal);
      init?.signal?.throwIfAborted();
    }
  };
}

/** 조금 뒤, 또는 인터넷이 다시 연결됐다고 할 때까지 */
function waitForNetwork(signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("online", done);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, RETRY_MS);
    window.addEventListener("online", done);
    signal?.addEventListener("abort", done);
  });
}

let installed = false;
export function installSteadyFetch() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.fetch = steady(window.fetch.bind(window), waitForNetwork);
}
