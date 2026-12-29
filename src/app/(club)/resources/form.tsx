"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { addLink, finishFile, startFile } from "./actions";
import { SECTIONS } from "./sections";

export function AddResource() {
  const router = useRouter(), form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ text: string; ok?: boolean }>({ text: "" });
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget), file = data.get("file") as File, url = String(data.get("url")).trim(), section = String(data.get("section"));
    const title = String(data.get("title")).trim() || (file.size ? file.name.replace(/\.pdf$/i, "").replace(/[_\s]+/g, " ").slice(0, 120) : "");
    if (!file.size === !url) return setSaid({ text: "Choose a PDF or paste a link, not both." });
    if (!title) return setSaid({ text: "Enter a title." });
    setBusy(true); setSaid({ text: "" });
    try {
      let error: string | undefined;
      if (url) error = (await addLink({ section, title, url })).error;
      else {
        const start = await startFile(file.size);
        if ("error" in start) error = start.error;
        else {
          const sent = await fetch(start.url, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file });
          error = sent.ok ? (await finishFile({ path: start.path, section, title })).error : "The file could not be sent. Check that it’s a PDF under 50 MB.";
        }
      }
      setSaid(error ? { text: error } : { text: `Added “${title}”.`, ok: true });
      if (!error) { form.current?.reset(); router.refresh(); }
    } catch { setSaid({ text: "The connection was lost. Check the list above before trying again." }); }
    setBusy(false);
  };
  return (
    <form ref={form} onSubmit={submit} className="mt-6 grid max-w-3xl gap-5 sm:grid-cols-2">
      <label className="label">Section<select className="field" name="section">{Object.entries(SECTIONS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label className="label">Title<input className="field" name="title" maxLength={120} placeholder="Uses the file name if empty" /></label>
      <label className="label">PDF, up to 50 MB<input className="field" name="file" type="file" accept=".pdf,application/pdf" /></label>
      <label className="label">Or a link<input className="field" name="url" inputMode="url" maxLength={600} placeholder="https://drive.google.com/…" /></label>
      <div className="sm:col-span-2"><p role={said.ok ? "status" : "alert"} className="mb-4 empty:hidden">{said.text}</p><button className="button" disabled={busy}>{busy ? "Adding" : "Add resource"}</button></div>
    </form>
  );
}
