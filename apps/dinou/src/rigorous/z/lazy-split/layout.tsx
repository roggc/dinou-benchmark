import type { ReactNode } from "react";
import { Link } from "dinou";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

export default function Z102LazySplitLayout({ children }: { children: ReactNode }) {
  return (
    <section id="z102-layout" style={{ padding: 12 }}>
      <RigorousClientProbe id="z102-layout" label="Z102 Layout" />
      <nav style={{ display: "flex", gap: 10, marginTop: 8, marginBottom: 8 }}>
        <Link id="link-z102-hub" href="/rigorous/z/lazy-split/hub">
          Z102 Hub
        </Link>
        <Link id="link-z102-ssr" href="/rigorous/z/lazy-split/ssr">
          Z102 Lazy SSR
        </Link>
        <Link id="link-z102-ppr" href="/rigorous/z/lazy-split/ppr">
          Z102 Lazy PPR
        </Link>
      </nav>
      {children}
    </section>
  );
}
