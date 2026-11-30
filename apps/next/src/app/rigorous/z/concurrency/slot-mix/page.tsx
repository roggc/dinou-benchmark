import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { sleep } from "@/shared/lib/data";
import { getZ93SharedCatalogState } from "../../../next-cached-segments";

export const instant = false;

function jitterMs(seed: string, minMs: number, spanMs: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return minMs + (h % spanMs);
}

export default async function Z93SlotMixPage({
  searchParams,
}: {
  searchParams: Promise<{ nonce?: string }>;
}) {
  await connection();
  const [cat, c, h, sp] = await Promise.all([
    getZ93SharedCatalogState(),
    cookies(),
    headers(),
    searchParams,
  ]);
  const sessionId = c.get("z93_session")?.value || "anon";
  const tenant = h.get("x-z93-tenant") || "none";
  const nonce = sp?.nonce || "none";
  await sleep(jitterMs(sessionId + nonce, 8, 22));

  return (
    <div id="z93-slot-mix">
      <div id="z93-catalog-seq">{`CAT:${cat.z93CatalogSeq}`}</div>
      <div id="z93-slotmix-user">
        {`SM[${sessionId}|${tenant}|${nonce}]`}
      </div>
    </div>
  );
}
