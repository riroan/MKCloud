export async function register() {
  // 조건 안에서 불러와야 Edge 용 묶음에서 node:http 가 빠진다
  if (process.env.NEXT_RUNTIME === "nodejs") await import("@/lib/instrument-node");
}
