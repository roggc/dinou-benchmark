"use server";

import { revalidatePath } from "next/cache";

export async function encRevalidateRelPage() {
  revalidatePath("./");
  return { ok: true as const, kind: "rel-page" };
}

export async function encRevalidateRelLayout() {
  revalidatePath("./", "layout");
  return { ok: true as const, kind: "rel-layout" };
}

export async function encRevalidatePathRaw(target: string) {
  revalidatePath(target);
  return { ok: true as const, target };
}
