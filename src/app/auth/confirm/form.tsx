"use client";
import { useEffect, useState, useTransition } from "react";
import { finish } from "./actions";

type Link = { access_token: string; refresh_token: string } | { token_hash: string };
/** The address inside the token, shown so nobody is signed in to someone else's account without noticing. */
function address(token: string) {
  try { return String(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? ""); } catch { return ""; }
}
export function Confirm() {
  const [link, setLink] = useState<Link | "none" | null>(null);
  const [busy, start] = useTransition();
  useEffect(() => {
    const h = new URLSearchParams(location.hash.slice(1)), hash = new URLSearchParams(location.search).get("token_hash");
    const access_token = h.get("access_token"), refresh_token = h.get("refresh_token");
    setLink((old) => old ?? (access_token && refresh_token ? { access_token, refresh_token } : hash ? { token_hash: hash } : "none"));
    // The link's details shouldn't stay in the address bar or the history.
    history.replaceState(null, "", location.pathname);
  }, []);
  if (link === null) return <p role="status" className="mt-4 text-lead">Checking your link</p>;
  if (link === "none") return <><p role="alert" className="mt-4 max-w-xl text-lead">This link has expired or was already used.</p><p className="mt-6"><a href="/login" className="button">Request a new link</a></p></>;
  const email = "access_token" in link ? address(link.access_token) : "";
  return <>
    {email && <p className="mt-4 max-w-xl text-lead wrap-anywhere">You’re signing in as {email}.</p>}
    <button className="button mt-6" disabled={busy} onClick={() => start(async () => { const r = await finish(link).catch(() => ({ failed: true })); if (r.failed) setLink("none"); else location.replace("/"); })}>{busy ? "Signing in" : "Continue"}</button>
  </>;
}
