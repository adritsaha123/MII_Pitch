"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { finishUpload, startUpload, type Finished } from "./actions";

type Item = { key: number; file: File; state: "ready" | "sending" | "reading" | "done"; sent: number; result?: Finished };
const MAX_FILES = 10;

function send(url: string, mime: string, file: File, progress: (part: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", mime);
    x.upload.onprogress = (e) => e.lengthComputable && progress(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error("refused")));
    x.onerror = () => reject(new Error("offline"));
    x.send(file);
  });
}

function Status({ item }: { item: Item }) {
  if (item.state === "ready") return <>Ready</>;
  if (item.state === "sending") return <>Uploading, {Math.round(item.sent * 100)}%</>;
  if (item.state === "reading") return <>Reading and grading</>;
  const r = item.result!;
  if ("error" in r) return <>Not uploaded. {r.error}</>;
  if (r.pitch) return <>Grade {r.grade}. In the record now. <Link href={`/pitches/${r.pitch}`}>See the pitch</Link></>;
  return <>Grade {r.grade}. Uploaded, and waiting for an admin to check:<ul className="mt-1 list-disc pl-5">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul></>;
}

export function Uploader({ today }: { today: string }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");
  const [freshman, setFreshman] = useState(false);
  const count = useRef(0);
  const waiting = items.filter((i) => i.state === "ready");

  const add = (list: FileList | null) => {
    if (busy || !list?.length) return;
    const files = [...list];
    const same = (f: File) => items.some((i) => i.state === "ready" && i.file.name === f.name && i.file.size === f.size && i.file.lastModified === f.lastModified);
    const fits = files.filter((f) => /\.(pptx|pdf)$/i.test(f.name) && f.size > 0 && f.size <= 50 * 1024 * 1024);
    const good = fits.filter((f) => !same(f));
    const room = Math.max(0, MAX_FILES - waiting.length);
    setNote([
      fits.length < files.length && "Files that aren’t PowerPoint (.pptx) or PDF, or are over 50 MB, were left out.",
      good.length > room && `You can upload ${MAX_FILES} files at a time.`,
    ].filter(Boolean).join(" "));
    setItems((old) => [...old, ...good.slice(0, room).map((file) => ({ key: count.current++, file, state: "ready" as const, sent: 0 }))]);
  };
  const change = (key: number, next: Partial<Item>) => setItems((old) => old.map((i) => (i.key === key ? { ...i, ...next } : i)));

  const upload = async () => {
    setBusy(true);
    for (const { key, file } of waiting) {
      let result: Finished;
      try {
        change(key, { state: "sending" });
        const start = await startUpload({ name: file.name, size: file.size });
        if ("error" in start) result = start;
        else {
          await send(start.url, start.mime, file, (sent) => change(key, { sent }));
          change(key, { state: "reading" });
          result = await finishUpload({ id: start.id, date, freshman });
        }
      } catch {
        result = { error: "The connection was lost. Check “Your uploads” below before trying again." };
      }
      change(key, { state: "done", result });
    }
    setBusy(false);
    router.refresh();
  };

  return (
    <div className="mt-8 max-w-3xl">
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
        className={`block cursor-pointer border border-dashed border-black px-6 py-12 text-center focus-within:outline-2 focus-within:outline-offset-3 focus-within:outline-black ${over ? "bg-stone" : "bg-white"}`}>
        <span className="block text-lead">Drop decks here, or <span className="underline underline-offset-4">choose files</span></span>
        <span className="mt-2 block font-sans text-small">PowerPoint (.pptx) or PDF, up to 50 MB each</span>
        <input type="file" multiple accept=".pptx,.pdf" className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </label>
      <p role="status" className="mt-3 min-h-6">{note}</p>
      {items.length > 0 && <ul className="font-sans text-small" aria-live="polite">{items.map((i) => (
        <li key={i.key} className="grid grid-cols-1 gap-x-6 gap-y-1 border-b border-stone py-3 sm:grid-cols-2">
          <span className="min-w-0 wrap-anywhere">{i.file.name}{i.state === "ready" && !busy && <button type="button" className="ml-3 cursor-pointer py-2.5 underline underline-offset-4"
            aria-label={`Remove ${i.file.name}`} onClick={() => setItems((old) => old.filter((x) => x.key !== i.key))}>Remove</button>}</span>
          <div><Status item={i} /></div>
        </li>
      ))}</ul>}
      {(waiting.length > 0 || busy) && <form className="mt-6 space-y-5" onSubmit={(e) => { e.preventDefault(); if (!busy) void upload(); }}>
        <label className="label max-w-xs">Pitch date (optional)
          <input className="field" type="date" min="1998-01-01" max={today} value={date} disabled={busy} onChange={(e) => setDate(e.target.value)} />
          <span className="mt-1 block font-serif text-body font-normal">Used for every deck above that doesn’t show its own date.</span></label>
        <label className="flex items-center gap-3 font-sans text-small font-medium"><input type="checkbox" className="size-5 accent-black" checked={freshman} disabled={busy} onChange={(e) => setFreshman(e.target.checked)} />All of these are freshman projects</label>
        <button className="button" disabled={busy}>{busy ? "Uploading" : `Upload ${waiting.length} ${waiting.length === 1 ? "deck" : "decks"}`}</button>
      </form>}
    </div>
  );
}
