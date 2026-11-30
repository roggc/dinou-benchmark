"use server";

import { redirect } from "dinou";
import {
  revalidateLayout,
  revalidatePage,
  revalidatePath,
  revalidateTag,
} from "dinou/server";
import {
  mutateRigorousState,
  type RigorousState,
} from "@/shared/lib/rigorous-state";

export async function rcMutateAndRevalPage(
  target: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  await revalidatePage(target);
  return { ok: true as const, target };
}

export async function rcMutateAndRevalPath(
  target: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  await revalidatePath(target);
  return { ok: true as const, target };
}

export async function rcMutateRevalAndRedirect(
  target: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  await revalidatePage(target);
  return redirect(target);
}

export async function rcMutateAndRevalTag(
  tag: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  await revalidateTag(tag);
  return { ok: true as const, tag };
}

export async function rcMutateAndRevalLayout(
  layoutPath: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  await revalidateLayout(layoutPath);
  return { ok: true as const, layoutPath };
}
