import small from "@/assets/lattice-small.webp";
import wide from "@/assets/lattice.webp";

/** The black band that opens every page, with the photo from the club's home page behind it. */
export function Backdrop() {
  return <>
    <picture><source media="(min-width: 48rem)" srcSet={wide.src} /><img src={small.src} alt="" className="absolute inset-0 -z-10 size-full object-cover" /></picture>
    <div className="absolute inset-0 -z-10 bg-black/65" />
  </>;
}
export function Head({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="band relative isolate overflow-hidden bg-black pt-16 pb-10 text-white md:pt-32 md:pb-14"><Backdrop />
      <div className="inner"><h1 className="text-title wrap-anywhere">{title}</h1>{children}</div>
    </section>
  );
}
