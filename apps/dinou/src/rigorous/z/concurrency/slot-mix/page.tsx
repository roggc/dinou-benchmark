import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function jitterMs(seed: string, minMs: number, spanMs: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return minMs + (h % spanMs);
}

function Z93SharedCatalog() {
  const s = getRigorousState();
  return <div id="z93-catalog-seq">{`CAT:${s.z93CatalogSeq}`}</div>;
}

export default async function Z93SlotMixPage() {
  const ctx = getContext();
  const sessionId = String(ctx?.req?.cookies?.z93_session || "anon");
  const tenant = String(ctx?.req?.headers?.["x-z93-tenant"] || "none");
  const nonce = String(ctx?.req?.query?.nonce || "none");
  await sleep(jitterMs(sessionId + nonce, 8, 22));

  return (
    <div id="z93-slot-mix">
      <DinouCacheSlot
        id="z93-shared-catalog"
        tags={["z93-catalog"]}
        revalidate={3600}
      >
        <Z93SharedCatalog />
      </DinouCacheSlot>
      <div id="z93-slotmix-user">
        {`SM[${sessionId}|${tenant}|${nonce}]`}
      </div>
    </div>
  );
}
