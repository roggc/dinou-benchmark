"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  bumpRigorousKeys,
  mutateRigorousState,
} from "@/shared/lib/rigorous-state";

export async function sfImportedAction(tag: string) {
  const next = bumpRigorousKeys(["cubeSfCallCount"]);
  mutateRigorousState({ cubeSfLastMutation: `imported:${tag}` });
  return {
    ok: true as const,
    result: `imported:${tag}#${next.cubeSfCallCount}`,
  };
}

export async function sfBoundLabelAction(boundLabel: string, arg: string) {
  const next = bumpRigorousKeys(["cubeSfCallCount"]);
  mutateRigorousState({ cubeSfLastMutation: `${boundLabel}:${arg}` });
  return {
    ok: true as const,
    result: `${boundLabel}:${arg}#${next.cubeSfCallCount}`,
  };
}

export async function sfShellFormAction(
  _prevState: { status: string; seq: number },
  formData: FormData
) {
  const note = String(formData.get("note") ?? "empty");
  const targetSeq = Number(formData.get("targetSeq")) || 781;
  const next = mutateRigorousState({
    cubeSfPageSlotSeq: targetSeq,
    cubeSfLastMutation: `form:${note}`,
  });
  updateTag("cube-sf-page-slot-tag");
  updateTag("slot:cube-sf-page-slot");
  return {
    status: `saved:${note}`,
    seq: next.cubeSfPageSlotSeq,
  };
}

export async function sfHoleRedirectAction(formData: FormData) {
  const reason = String(formData.get("reason") ?? "hole-redirect");
  mutateRigorousState({
    cubeSfLastMutation: `redirect:${reason}`,
  });
  updateTag("cube-sf-l1-slot-tag");
  updateTag("slot:cube-sf-l1-slot");
  redirect("/rigorous/cube/sf-in-cube/done");
}
