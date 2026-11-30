"use server";

import { getContext } from "dinou";
import { revalidateTag } from "dinou/server";
import {
  bumpRigorousKeys,
  mutateRigorousState,
} from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function jitterMs(seed: string, minMs: number, spanMs: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return minMs + (h % spanMs);
}

export async function z93EchoSessionAction(arg: string) {
  const ctx = getContext();
  const sessionId = String(ctx?.req?.cookies?.z93_session || "anon");
  const tenant = String(ctx?.req?.headers?.["x-z93-tenant"] || "none");
  const nonce = String(ctx?.req?.headers?.["x-z93-nonce"] || "none");
  await sleep(jitterMs(sessionId + nonce, 5, 25));
  ctx?.res?.cookie("z93_sf_echo", sessionId, { path: "/" });
  bumpRigorousKeys(["z93SfCallCount"]);
  return { sessionId, tenant, nonce, arg };
}

export async function z93RevalidateCatalogAction(nextSeq: number) {
  mutateRigorousState({ z93CatalogSeq: nextSeq });
  await revalidateTag("z93-catalog");
  return { ok: true as const, seq: nextSeq };
}
