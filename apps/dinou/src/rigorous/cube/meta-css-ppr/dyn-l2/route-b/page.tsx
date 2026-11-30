import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import routeBStyles from "./route-b.module.css";

async function McRouteBHole() {
  const ctx = getContext();
  const qTag = typeof ctx?.req?.query?.tag === "string" ? ctx.req.query.tag : "b-live";
  await sleep(10);
  const s = getRigorousState();
  return (
    <>
      <meta name="x-cube-hole" content={`hole-b-v${s.cubeMcRouteBHoleSeq}`} />
      <div id="cube-mc-route-b-hole" className={routeBStyles.routeBHole}>
        MC Route B PPR Hole ({qTag}) Seq:{" "}
        <span id="cube-mc-route-b-hole-seq">{s.cubeMcRouteBHoleSeq}</span>
      </div>
    </>
  );
}

export default function CubeMetaCssRouteBPage() {
  const s = getRigorousState();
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
