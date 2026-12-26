import { CountHops } from "@/components/back-link";
import { OutboxSender } from "@/components/chat/outbox";
import { OfflineBanner } from "@/components/items/live";
import { ServiceWorker } from "@/components/service-worker";
import { ToastProvider } from "@/components/ui/toast";
import { requireUserIdOrLogin } from "@/lib/auth-server";

// 로그인 뒤의 화면들. proxy 가 1차로 막고, 여기서 세션 버전(DB)까지 다시 확인한다.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUserIdOrLogin();
  return (
    <ToastProvider>
      {children}
      <OfflineBanner />
      <OutboxSender />
      <CountHops />
      <ServiceWorker />
    </ToastProvider>
  );
}
