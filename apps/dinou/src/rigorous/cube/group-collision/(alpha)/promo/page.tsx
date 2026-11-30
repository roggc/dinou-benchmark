import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function PromoHole() {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-promo-hole">
      Promo Hole Seq: <span id="cube-grp-promo-hole-seq">{s.cubeGrpPromoHoleSeq}</span> | v:{" "}
      <span id="cube-grp-promo-hole-v">{v}</span>
    </div>
  );
}

export default function CubeGroupPromoPage() {
  const s = getRigorousState();
  return (
    <div id="cube-grp-promo-page" style={{ marginTop: 8 }}>
      <div>
        Promo Page Shell Seq: <span id="cube-grp-promo-shell-seq">{s.cubeGrpPromoShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading promo hole...</div>}>
        <PromoHole />
      </Suspense>
    </div>
  );
}
