import { Brand } from "@/components/brand";
import { Backdrop } from "@/components/head";
import { LoginForm } from "./form";

export default async function Login({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-black text-white"><Backdrop />
      <Brand />
      <div className="band my-auto w-full pb-20"><div className="inner">
        <h1>Pitch Record</h1>
        <p className="mt-4 max-w-xl text-lead">Every stock the club has pitched, who pitched it, and what happened next.</p>
        <LoginForm expired={!!(await searchParams).expired} />
      </div></div>
    </main>
  );
}
