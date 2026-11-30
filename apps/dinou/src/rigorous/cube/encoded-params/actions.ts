"use server";

import { revalidateLayout, revalidatePage, revalidatePath } from "dinou/server";

export async function encRevalidateRelPage() {
  await revalidatePage("./");
  return { ok: true as const, kind: "rel-page" };
}

export async function encRevalidateRelLayout() {
  await revalidateLayout("./");
  return { ok: true as const, kind: "rel-layout" };
}

export async function encRevalidatePathRaw(target: string) {
  await revalidatePath(target);
  return { ok: true as const, target };
}
