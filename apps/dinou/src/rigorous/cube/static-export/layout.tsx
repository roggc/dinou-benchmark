import type { ReactNode } from "react";
import { Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

function SeOuterSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-se-outer-slot-box">
      Static Export Outer Slot: <span id="cube-se-outer-slot-seq">{s.cubeSeOuterSlotSeq}</span>
    </div>
  );
}

export default function CubeStaticExportLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-se-outer" style={{ padding: 12 }}>
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Static Export Outer Shell:{" "}
          <span id="cube-se-outer-shell-seq">{s.cubeSeOuterShellSeq}</span>
        </div>
        <RigorousClientProbe id="se-outer" label="Static Export Outer" />
        <DinouCacheSlot id="cube-se-outer-slot" tags={["cube-se-outer-slot-tag"]} revalidate={3600}>
          <SeOuterSlot />
        </DinouCacheSlot>
        <nav style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          <Link id="link-se-alpha" href="/rigorous/cube/static-export/a">
            Alpha A
          </Link>
          <Link id="link-se-beta" href="/rigorous/cube/static-export/b">
            Beta B
          </Link>
          <Link id="link-se-ca0" href="/rigorous/cube/static-export/ca">
            CA 0
          </Link>
          <Link id="link-se-ca1" href="/rigorous/cube/static-export/ca/guide">
            CA 1
          </Link>
          <Link id="link-se-ca2" href="/rigorous/cube/static-export/ca/guide/intro">
            CA 2
          </Link>
          <Link id="link-se-reset" href="/rigorous/cube/static-export/reset-branch">
            Reset
          </Link>
          <Link id="link-se-nolayout" href="/rigorous/cube/static-export/no-layout-branch">
            No Layout
          </Link>
        </nav>
        <div id="cube-se-outer-outlet">{children}</div>
      </div>
    </section>
  );
}
