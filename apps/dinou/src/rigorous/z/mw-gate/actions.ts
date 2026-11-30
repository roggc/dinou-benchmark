"use server";

import { getContext } from "dinou";
import { getRigorousState, mutateRigorousState } from "@/shared/lib/rigorous-state";

export async function z103SignInAction() {
  const ctx = getContext();
  ctx?.res?.cookie("z103_auth", "valid-session-103", { path: "/" });
  return { ok: true as const };
}

export async function z103ProtectedMutateAction() {
  const next = getRigorousState().z103ProtectedCount + 1;
  mutateRigorousState({ z103ProtectedCount: next });
  return { ok: true as const, count: next };
}
