import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function StrictHole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(15);
  return <span id="cube-guards-strict-hole">live-ok</span>;
}

export default function CubeGuardsStrictPage({ params }: { params?: { id?: string } }) {
  const s = getRigorousState();
  return (
    <div id="cube-guards-strict-page" style={{ marginTop: 8 }}>
      Strict ID: <span id="cube-guards-strict-id">{params?.id ?? "unknown"}</span> | Shell Seq:{" "}
      <span id="cube-guards-strict-shell-seq">{s.cubeGuardsStrictShellSeq}</span> | Hole:{" "}
      <Suspense fallback={<span>loading...</span>}>
        <StrictHole />
      </Suspense>
    </div>
  );
}
