import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { sleep } from "@/shared/lib/data";
import { getZ93PprShellState } from "../../../next-cached-segments";

function jitterMs(seed: string, minMs: number, spanMs: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return minMs + (h % spanMs);
}

async function Z93PprHole1() {
  await connection();
  const c = await cookies();
  const h = await headers();
  const sessionId = c.get("z93_session")?.value || "anon";
  const tenant = h.get("x-z93-tenant") || "none";
  await sleep(jitterMs(sessionId, 8, 14));
  return (
    <div id="z93-ppr-hole1">
      {`H1[${sessionId}|${tenant}]`}
    </div>
  );
}

async function Z93PprHole2({
  searchParams,
}: {
  searchParams: Promise<{ nonce?: string }>;
}) {
  await connection();
  const c = await cookies();
  const h = await headers();
  const sp = await searchParams;
  const sessionId = c.get("z93_session")?.value || "anon";
  const tenant = h.get("x-z93-tenant") || "none";
  const nonce = sp?.nonce || "none";
  await sleep(jitterMs(sessionId + nonce, 22, 20));
  return (
    <div id="z93-ppr-hole2">
      {`H2[${sessionId}|${tenant}|${nonce}]`}
    </div>
  );
}

export default async function Z93PprDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ nonce?: string }>;
}) {
  const shell = await getZ93PprShellState();
  return (
    <div id="z93-ppr-dashboard">
      <div id="z93-ppr-shell">{`z93-ppr-shell-pure:${shell.z93PprShellSeq}`}</div>
      <Suspense fallback={<div>Loading H1...</div>}>
        <Z93PprHole1 />
      </Suspense>
      <Suspense fallback={<div>Loading H2...</div>}>
        <Z93PprHole2 searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
