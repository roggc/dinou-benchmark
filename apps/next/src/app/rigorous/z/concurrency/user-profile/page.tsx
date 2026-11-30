import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { sleep } from "@/shared/lib/data";
import { Z93CaptureClient } from "../capture-client";

export const instant = false;

function jitterMs(seed: string, minMs: number, spanMs: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return minMs + (h % spanMs);
}

export default async function Z93UserProfilePage({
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
  await sleep(jitterMs(sessionId + nonce, 5, 35));

  return (
    <div id="z93-user-profile">
      <div id="z93-up-marker">
        {`UP[${sessionId}|${tenant}|${nonce}]`}
      </div>
      <Z93CaptureClient />
    </div>
  );
}
