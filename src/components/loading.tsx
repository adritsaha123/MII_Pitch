import { Backdrop } from "./head";

/** Shown the moment a link is clicked, in the place where the page's own heading will be. */
export function Loading() {
  return <section className="band relative isolate overflow-hidden bg-black pt-16 pb-10 text-white md:pt-32 md:pb-14"><Backdrop /><p role="status" className="inner text-title">Loading</p></section>;
}
