import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function MisNotFoundTtlHole() {
  const ctx = getContext();
  const tag = typeof ctx?.req?.query?.tag === "string" ? ctx.req.query.tag : "ttl";
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-mis-nf-ttl-hole">
      MIS NotFound TTL Hole tag={tag} | seq=
      <span id="cube-mis-nf-ttl-hole-seq">{s.cubeMisNotFoundTtlSeq}</span>
    </div>
  );
}

export default function CubeMidIsrToNotFoundTtlPage({
  params,
}: {
  params: { slug: string };
}) {
  const s = getRigorousState();
  return (
    <div id="cube-mis-nf-ttl-ok" style={{ border: "1px solid #0d9488", padding: 10 }}>
      <h3>Mid-ISR To-NotFound TTL=1s ({params.slug})</h3>
      <div>
        MIS NotFound TTL Shell (1s) Seq:{" "}
        <span id="cube-mis-nf-ttl-seq">{s.cubeMisNotFoundTtlSeq}</span>
      </div>
      <Suspense fallback={<div>Loading NF TTL hole...</div>}>
        <MisNotFoundTtlHole />
      </Suspense>
    </div>
  );
}
