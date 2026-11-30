import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function MisNotFoundHole() {
  const ctx = getContext();
  const tag = typeof ctx?.req?.query?.tag === "string" ? ctx.req.query.tag : "base";
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-mis-nf-hole">
      MIS NotFound PPR Hole tag={tag} | seq=<span id="cube-mis-nf-hole-seq">{s.cubeMisNotFoundSeq}</span>
    </div>
  );
}

export default function CubeMidIsrToNotFoundPage({
  params,
}: {
  params: { slug: string };
}) {
  const s = getRigorousState();
  return (
    <div id="cube-mis-nf-ok" style={{ border: "1px solid #16a34a", padding: 10 }}>
      <h3>Mid-ISR To-NotFound ({params.slug})</h3>
      <div>
        MIS NotFound Shell (3600s) Seq:{" "}
        <span id="cube-mis-nf-seq">{s.cubeMisNotFoundSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-mis-nf-hole-fallback">Loading NF hole...</div>}>
        <MisNotFoundHole />
      </Suspense>
    </div>
  );
}
