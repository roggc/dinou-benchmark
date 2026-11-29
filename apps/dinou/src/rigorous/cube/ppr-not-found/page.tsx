import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function NfHoleA() {
  const ctx = getContext();
  const rawOk = ctx?.req?.query?.ok;
  const okVal = typeof rawOk === "string" && rawOk ? rawOk : "default-ok";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-nf-hole-a">
      NF Hole A OK: <span id="cube-nf-hole-a-ok">{okVal}</span> | Seq:{" "}
      <span id="cube-nf-hole-a-seq">{s.cubeNfHoleASeq}</span>
    </div>
  );
}

async function NfHoleB() {
  const ctx = getContext();
  const missing = ctx?.req?.query?.missing;
  const setCookie = ctx?.req?.query?.setCookie;
  await sleep(15);
  if (setCookie === "1") {
    ctx?.res?.cookie?.("ppr_hole_ck", "from-ppr-hole", { path: "/" });
  }
  if (missing === "1") {
    ctx?.res?.status?.(404);
    return (
      <div id="cube-nf-hole-b-missing">
        Resource missing (404 handled inside PPR hole)
      </div>
    );
  }
  const s = getRigorousState();
  return (
    <div id="cube-nf-hole-b">
      NF Hole B Healthy Seq: <span id="cube-nf-hole-b-seq">{s.cubeNfHoleBSeq}</span>
    </div>
  );
}

export default function CubePprNotFoundPage() {
  const s = getRigorousState();
  return (
    <div id="cube-nf-page">
      <div>
        NF Page PPR Shell (3600s) Seq:{" "}
        <span id="cube-nf-page-shell-seq">{s.cubeNfPageShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading NF Hole A...</div>}>
        <NfHoleA />
      </Suspense>
      <Suspense fallback={<div>Loading NF Hole B...</div>}>
        <NfHoleB />
      </Suspense>
    </div>
  );
}
