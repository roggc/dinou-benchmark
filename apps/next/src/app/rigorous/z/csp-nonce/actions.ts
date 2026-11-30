"use server";

import { getRigorousState } from "@/shared/lib/rigorous-state";

export async function z105IncrementAction(tag: string) {
  const s = getRigorousState();
  s.z105ActionCount += 1;
  return { ok: true, count: s.z105ActionCount, tag: `${tag}:${s.z105ActionCount}` };
}
