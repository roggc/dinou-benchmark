import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import layoutStyles from "../layout.module.css";

async function McDynL2MetaAndSeq() {
  await connection();
  const s = getRigorousState();
  return (
    <>
      <meta name="x-cube-l2-dyn" content={`dyn-v${s.cubeMcDynL2Seq}`} />
      <span id="cube-mc-l2-dyn-seq">{s.cubeMcDynL2Seq}</span>
    </>
  );
}

export default function CubeMetaCssDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-mc-l2-dyn" className={layoutStyles.l2Dyn}>
      <div>
        MC Dynamic L2 (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-mc-l2-dyn-seq">...</span>}>
          <McDynL2MetaAndSeq />
        </Suspense>
      </div>
      <div id="cube-mc-l2-outlet" style={{ marginTop: 8 }}>
        {children}
      </div>
    </div>
  );
}
