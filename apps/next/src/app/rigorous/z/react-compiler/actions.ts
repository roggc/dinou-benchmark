"use server";

import { updateTag } from "next/cache";
import { mutateRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

export type Z96ActionState = {
  count: number;
  last: string;
};

export async function z96CompilerAction(
  prevState: Z96ActionState,
  formData: FormData
): Promise<Z96ActionState> {
  const note = String(formData.get("note") ?? "").trim() || "empty";
  await sleep(120);
  return { count: prevState.count + 1, last: note };
}

export async function z96BumpSlotAction(nextSeq: number) {
  mutateRigorousState({ z96CompilerSlotSeq: nextSeq });
  updateTag("z96-compiler-slot-tag");
  updateTag("slot:z96-compiler-slot");
  return { ok: true as const, seq: nextSeq };
}
