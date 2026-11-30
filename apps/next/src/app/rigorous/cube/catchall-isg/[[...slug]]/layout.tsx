import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getCubeCatchallSeq, getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeCaL2ShellState, getCubeCaL2SlotState } from "../../../next-cached-segments";
import { QueryParamSpan } from "../../query-param-span";

async function CatchallL2SlotContent({ slugKey }: { slugKey: string }) {
  const s = await getCubeCaL2SlotState(slugKey);
  return (
    <div id="cube-ca-l2-slot-box">
      Catchall L2 Slot ({slugKey}) Seq:{" "}
      <span id="cube-ca-l2-slot-seq">{getCubeCatchallSeq(s, slugKey, "L2Slot")}</span>
    </div>
  );
}

async function CatchallL2Hole({ slugKey }: { slugKey: string }) {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ca-l2-hole">
      Catchall L2 Hole ({slugKey}) Seq:{" "}
      <span id="cube-ca-l2-hole-seq">{getCubeCatchallSeq(s, slugKey, "L2Hole")}</span> | v:{" "}
      <QueryParamSpan id="cube-ca-l2-hole-v" name="v" fallback="0" />
    </div>
  );
}

export default async function CubeCatchallSlugLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const slugKey = Array.isArray(slug) && slug.length > 0 ? slug.join("/") : "root";
  const s = await getCubeCaL2ShellState(slugKey);
  return (
    <div id="cube-ca-l2" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        Catchall L2 (<span id="cube-ca-slug-key">{slugKey}</span>) Shell Seq:{" "}
        <span id="cube-ca-l2-shell-seq">{getCubeCatchallSeq(s, slugKey, "L2Shell")}</span>
      </div>
      <CatchallL2SlotContent slugKey={slugKey} />
      <Suspense fallback={<div>Loading catchall L2 hole...</div>}>
        <CatchallL2Hole slugKey={slugKey} />
      </Suspense>
      <div id="cube-ca-l2-outlet">{children}</div>
    </div>
  );
}
