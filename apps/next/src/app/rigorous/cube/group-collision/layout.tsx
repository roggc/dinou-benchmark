import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeGrpOuterShellState } from "../../next-cached-segments";

export default async function CubeGroupCollisionOuterLayout({
  children,
}: {
  children: ReactNode;
}) {
  const s = await getCubeGrpOuterShellState();
  return (
    <section id="cube-grp-outer" style={{ padding: 12 }}>
      <RigorousControls suite="cube-67-group-collision" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Group Outer L1 Shell Seq:{" "}
          <span id="cube-grp-outer-shell-seq">{s.cubeGrpOuterShellSeq}</span>
        </div>
        <RigorousClientProbe id="grp-outer" label="Group Outer L1" />
        <nav style={{ display: "flex", gap: 12, marginTop: 8 }}>
          <Link id="link-grp-promo" href="/rigorous/cube/group-collision/promo">
            Alpha Promo
          </Link>
          <Link id="link-grp-settings" href="/rigorous/cube/group-collision/settings">
            Beta Settings
          </Link>
        </nav>
        <div id="cube-grp-outer-outlet">{children}</div>
      </div>
    </section>
  );
}
