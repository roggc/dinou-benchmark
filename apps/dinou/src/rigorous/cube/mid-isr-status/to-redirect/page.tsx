import { Suspense } from "react";
import { ClientRedirect, getContext, redirect } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

const TARGET_PATH = "/rigorous/cube/mid-isr-status/target";

async function MisRedirectHole() {
  const ctx = getContext();
  const tag = typeof ctx?.req?.query?.tag === "string" ? ctx.req.query.tag : "live";
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-mis-redir-hole">
      MIS Redirect PPR Hole tag={tag} | seq=
      <span id="cube-mis-redir-hole-seq">{s.cubeMisRedirectSeq}</span>
    </div>
  );
}

export default function CubeMidIsrToRedirectPage() {
  const s = getRigorousState();
  if (s.cubeMisRedirectMode === "redirect") {
    return redirect(TARGET_PATH);
  }
  if (s.cubeMisRedirectMode === "res-redirect") {
    getContext().res.redirect(TARGET_PATH);
    return <div id="cube-mis-redir-fallback">Redirecting via res.redirect...</div>;
  }
  if (s.cubeMisRedirectMode === "client-redirect") {
    return <ClientRedirect to={TARGET_PATH} />;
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
