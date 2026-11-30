import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import { getZ91ErrPprShellState } from "../../../next-cached-segments";

async function Z91ThrowingHole({
  searchParams,
}: {
  searchParams: Promise<{ boom?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  await sleep(15);
  const s = getRigorousState();
  if (sp?.boom === "1" || s.z91TriggerErr) {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_PPR_HOLE");
  }
  return <div id="z91-ppr-hole-ok">ppr-hole-ok</div>;
}

export default async function Z91ErrPprHolePage({
  searchParams,
}: {
  searchParams: Promise<{ boom?: string }>;
}) {
  const shell = await getZ91ErrPprShellState();
  return (
    <div id="z91-ppr-shell">
      <div id="z91-ppr-shell-marker">{shell.shellMarker}</div>
      <RigorousHoleErrorBoundary id="z91-ppr-hole-boundary">
        <Suspense fallback={<div>Loading hole...</div>}>
          <Z91ThrowingHole searchParams={searchParams} />
        </Suspense>
      </RigorousHoleErrorBoundary>
    </div>
  );
}
