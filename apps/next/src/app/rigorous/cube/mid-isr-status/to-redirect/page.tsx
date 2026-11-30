import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeMisRedirectState } from "../../../next-cached-segments";
import { NextClientRedirect } from "../next-client-redirect";

const TARGET_PATH = "/rigorous/cube/mid-isr-status/target";

async function MisRedirectHole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-mis-redir-hole">
      MIS Redirect PPR Hole tag=live | seq=
      <span id="cube-mis-redir-hole-seq">{s.cubeMisRedirectSeq}</span>
    </div>
  );
}

export default async function CubeMidIsrToRedirectPage() {
  const s = await getCubeMisRedirectState();
  if (s.cubeMisRedirectMode === "redirect" || s.cubeMisRedirectMode === "res-redirect") {
    redirect(TARGET_PATH);
  }
  if (s.cubeMisRedirectMode === "client-redirect") {
    return <NextClientRedirect to={TARGET_PATH} />;
  }
  return (
    <div id="cube-mis-redir-ok" style={{ border: "1px solid #16a34a", padding: 10 }}>
      <h3>Mid-ISR To-Redirect Active</h3>
      <div>
        MIS Redirect Shell (3600s) Seq:{" "}
        <span id="cube-mis-redir-seq">{s.cubeMisRedirectSeq}</span>
      </div>
      <Suspense fallback={<div>Loading redirect hole...</div>}>
        <MisRedirectHole />
      </Suspense>
    </div>
  );
}
