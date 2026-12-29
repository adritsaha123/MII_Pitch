import { Brand } from "@/components/brand";
import { Backdrop } from "@/components/head";
import { Confirm } from "./form";

// Rendered per request, so its scripts carry that request's security nonce.
export const dynamic = "force-dynamic";
export default function ConfirmPage() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-black text-white"><Backdrop />
      <Brand />
      <div className="band my-auto w-full pb-20"><div className="inner"><h1>Sign in</h1><Confirm /></div></div>
    </main>
  );
}
