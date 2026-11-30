import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeMcRouteBShellState } from "../../../../next-cached-segments";
import routeBStyles from "./route-b.module.css";

async function McRouteBHole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <>
      <meta name="x-cube-hole" content={`hole-b-v${s.cubeMcRouteBHoleSeq}`} />
      <div id="cube-mc-route-b-hole" className={routeBStyles.routeBHole}>
        MC Route B PPR Hole (b-live) Seq:{" "}
        <span id="cube-mc-route-b-hole-seq">{s.cubeMcRouteBHoleSeq}</span>
      </div>
    </>
  );
}

export default async function CubeMetaCssRouteBPage() {
  const s = await getCubeMcRouteBShellState();
  const seq = s.cubeMcRouteBShellSeq;
  return (
    <>
      <title>{`Cube Route B v${seq}`}</title>
      <meta name="description" content={`Desc B v${seq}`} />
      <link rel="canonical" href="https://example.test/rigorous/cube/meta-css-ppr/route-b" />
      <div id="cube-mc-route-b-shell" className={routeBStyles.routeBShell}>
        <h3>Meta+CSS PPR Route B</h3>
        <div>
          MC Route B Static PPR Shell (3600s) Seq:{" "}
          <span id="cube-mc-route-b-shell-seq">{seq}</span>
        </div>
        <Suspense fallback={<div id="cube-mc-route-b-fallback">Loading Route B hole...</div>}>
          <McRouteBHole />
        </Suspense>
      </div>
    </>
  );
}
