import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function jitterMs(seed: string, minMs: number, spanMs: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return minMs + (h % spanMs);
}

async function Z93PprHole1() {
  const ctx = getContext();
  const sessionId = String(ctx?.req?.cookies?.z93_session || "anon");
  const tenant = String(ctx?.req?.headers?.["x-z93-tenant"] || "none");
  await sleep(jitterMs(sessionId, 8, 14));
  return (
    <div id="z93-ppr-hole1">
      {`H1[${sessionId}|${tenant}]`}
    </div>
  );
}

async function Z93PprHole2() {
  const ctx = getContext();
  const sessionId = String(ctx?.req?.cookies?.z93_session || "anon");
  const tenant = String(ctx?.req?.headers?.["x-z93-tenant"] || "none");
  const nonce = String(ctx?.req?.query?.nonce || "none");
  await sleep(jitterMs(sessionId + nonce, 22, 20));
  return (
    <div id="z93-ppr-hole2">
      {`H2[${sessionId}|${tenant}|${nonce}]`}
    </div>
  );
}

export default function Z93PprDashboardPage() {
  const s = getRigorousState();
  return (
    <div id="z93-ppr-dashboard">
      <div id="z93-ppr-shell">{`z93-ppr-shell-pure:${s.z93PprShellSeq}`}</div>
      <Suspense fallback={<div>Loading H1...</div>}>
        <Z93PprHole1 />
      </Suspense>
      <Suspense fallback={<div>Loading H2...</div>}>
        <Z93PprHole2 />
      </Suspense>
    </div>
  );
}
