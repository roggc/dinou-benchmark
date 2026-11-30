"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  mutateRigorousState,
  type RigorousState,
} from "@/shared/lib/rigorous-state";

export async function rcMutateAndRevalPage(
  target: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  updateTag(`page:${target}`);
  return { ok: true as const, target };
}

export async function rcMutateAndRevalPath(
  target: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  revalidatePath(target);
  return { ok: true as const, target };
}

export async function rcMutateRevalAndRedirect(
  target: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  updateTag(`page:${target}`);
  redirect(target);
}

export async function rcMutateAndRevalTag(
  tag: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  updateTag(tag);
  return { ok: true as const, tag };
}

export async function rcMutateAndRevalLayout(
  layoutPath: string,
  patch: Partial<RigorousState>
) {
  mutateRigorousState(patch);
  updateTag(`layout:${layoutPath}`);
  return { ok: true as const, layoutPath };
}
