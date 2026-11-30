"use server";

import { revalidateTag } from "dinou/server";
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
  await revalidateTag("z96-compiler-slot-tag");
  return { ok: true as const, seq: nextSeq };
}
