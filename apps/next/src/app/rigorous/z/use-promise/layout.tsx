import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

export default function Z101UsePromiseLayout({ children }: { children: ReactNode }) {
  return (
    <section id="z101-layout" style={{ padding: 12 }}>
      <RigorousClientProbe id="z101-layout" label="Z101 Layout" />
      <nav style={{ display: "flex", gap: 10, marginTop: 8, marginBottom: 8 }}>
        <Link id="link-z101-hub" href="/rigorous/z/use-promise/hub">
          Z101 Hub
        </Link>
        <Link id="link-z101-ssr" href="/rigorous/z/use-promise/ssr">
          Z101 SSR Promise
        </Link>
        <Link id="link-z101-ppr" href="/rigorous/z/use-promise/ppr">
          Z101 PPR Promise
        </Link>
      </nav>
      {children}
    </section>
  );
}
