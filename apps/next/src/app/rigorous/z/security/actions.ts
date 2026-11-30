"use server";

import { redirect } from "next/navigation";
import { getRigorousState, mutateRigorousState } from "@/shared/lib/rigorous-state";

export async function z91PingAction(tag: string) {
  const next = mutateRigorousState({ z91PingCount: getRigorousState().z91PingCount + 1 });
  return { ok: true as const, tag, count: next.z91PingCount };
}

export async function z91ThrowSecretAction(): Promise<{ ok: boolean }> {
  throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_SF");
}

export async function z91OpenRedirectAction(target: string) {
  redirect(target);
}
