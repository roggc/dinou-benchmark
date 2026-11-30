"use server";

import { getRigorousState, mutateRigorousState } from "@/shared/lib/rigorous-state";

export async function z104ValidPingAction(label: string) {
  const next = getRigorousState().z104PingCount + 1;
  mutateRigorousState({ z104PingCount: next });
  return { ok: true as const, pong: `pong:${label}#${next}`, count: next };
}
