import type { ReactNode } from "react";
import { Link } from "dinou";
import { getRigorousState } from "../../../shared/lib/rigorous-state";
import { RigorousClientProbe } from "../../../shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

export default function PprMixedL1StaticLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="ppr-mixed-l1-layout" style={{ border: "2px solid #00695c", padding: 12 }}>
      <RigorousControls suite="ppr-mixed" />
      <div>
        <strong>Mixed-PPR L1 Static Layout (ppr=false) Seq:</strong>{" "}
        <span id="ppr-mixed-l1-seq">{s.pprMixedL1Seq}</span>
        <RigorousClientProbe id="ppr-mixed-l1-client" label="Mixed L1 Client" />
      </div>
      <nav style={{ display: "flex", gap: 10, margin: "8px 0" }}>
        <Link id="nav-mixed-static-page" href="/rigorous/ppr/mixed/l2-ppr">
          L2 PPR → Static Page
        </Link>
        <Link id="nav-mixed-ppr-leaf" href="/rigorous/ppr/mixed/l2-ppr/ppr-leaf">
          L2 PPR → PPR Leaf
        </Link>
      </nav>
      <div id="ppr-mixed-l1-outlet">{children}</div>
    </div>
  );
}
