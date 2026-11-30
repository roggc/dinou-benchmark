import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeGrpPromoShellState } from "../../../../next-cached-segments";
import { QueryParamSpan } from "../../../query-param-span";

async function PromoHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-promo-hole">
      Promo Hole Seq: <span id="cube-grp-promo-hole-seq">{s.cubeGrpPromoHoleSeq}</span> | v:{" "}
      <QueryParamSpan id="cube-grp-promo-hole-v" name="v" fallback="0" />
    </div>
  );
}

export default async function CubeGroupPromoPage() {
  const s = await getCubeGrpPromoShellState();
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
