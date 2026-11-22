"use server";

import { updateTag } from "next/cache";
import {
  bumpRigorousKeys,
  getRigorousState,
  mutateRigorousState,
  resetRigorousState,
  type RigorousState,
} from "@/shared/lib/rigorous-state";
import { warmNextUseCacheBaseline } from "./next-cached-segments";

const RESET_TAGS = [
  "hs-l1-layout-tag",
  "layout:/rigorous/hs",
  "hs-index-page-tag",
  "page:/rigorous/hs",
  "hs-l2-layout-tag",
  "layout:/rigorous/hs/nested",
  "hs-nested-page1-tag",
  "page:/rigorous/hs/nested",
  "hs-nested-page2-tag",
  "page:/rigorous/hs/nested/page-2",
  "hs-sibling-a-tag",
  "page:/rigorous/hs/sibling-a",
  "hs-sibling-b-tag",
  "page:/rigorous/hs/sibling-b",
  "page:/rigorous/hs/ttl-layout",
  "hs-asym-static-page-tag",
  "page:/rigorous/hs/dyn-layout-static-page",
  "subtree:/rigorous/hs/dyn-layout-static-page",
  "cs-static-page-tag",
  "page:/rigorous/cache-slot/static-host",
  "cs-tag-static-slot",
  "cs-tag-banner",
  "cs-tag-alpha",
  "cs-tag-beta",
  "cs-tag-gamma",
  "cs-tag-shared",
  "cs-tag-only",
  "cs-tag-nested-inner",
  "cs-tag-nested-outer",
  "cs-tag-fast",
  "cs-tag-stampede",
  "slot:cs-slot-stampede",
  "ppr-rig-shell-tag",
  "page:/rigorous/ppr",
  "subtree:/rigorous/ppr",
  "layout:/rigorous/ppr/inherited",
  "page:/rigorous/ppr/inherited",
  "page:/rigorous/ppr/inherited/opt-out",
  "page:/rigorous/ppr/ttl-shell",
  "ppr-mixed-l1-tag",
  "layout:/rigorous/ppr/mixed",
  "subtree:/rigorous/ppr/mixed",
  "ppr-mixed-l2-tag",
  "layout:/rigorous/ppr/mixed/l2-ppr",
  "subtree:/rigorous/ppr/mixed/l2-ppr",
  "ppr-mixed-static-page-tag",
  "page:/rigorous/ppr/mixed/l2-ppr",
  "ppr-mixed-ppr-leaf-tag",
  "page:/rigorous/ppr/mixed/l2-ppr/ppr-leaf",
  "subtree:/rigorous/ppr/mixed/l2-ppr/ppr-leaf",
  "syn-shell-tag",
  "page:/rigorous/ppr-cache-slot",
  "syn-tag-shell-slot",
  "syn-tag-shell-ttl",
  "syn-tag-static-susp-slot",
  "syn-tag-hole-slot-a",
  "syn-tag-hole-ttl",
  "syn-tag-nested-outer",
  "syn-tag-nested-inner",
  "syn-tag-client-slot",
  "hscs-l1-layout-tag",
  "layout:/rigorous/hs-cache-slot",
  "hscs-tag-l1-slot",
  "hscs-tag-l1-outer",
  "hscs-tag-l1-inner",
  "hscs-tag-sidebar-slot",
  "hscs-l2-layout-tag",
  "layout:/rigorous/hs-cache-slot/nested",
  "hscs-tag-l2-slot",
  "hscs-nested-page-tag",
  "page:/rigorous/hs-cache-slot/nested",
  "hscs-tag-nested-page-slot",
  "hscs-page-a-tag",
  "page:/rigorous/hs-cache-slot",
  "hscs-page-b-tag",
  "page:/rigorous/hs-cache-slot/page-b",
  "hscs-tag-shared",
  "hscs-tag-page-a-slot",
  "slot:hscs-page-a-slot",
  "hsppr-l1-layout-tag",
  "layout:/rigorous/hs-ppr",
  "hsppr-page-a-tag",
  "page:/rigorous/hs-ppr",
  "hsppr-page-b-tag",
  "page:/rigorous/hs-ppr/ppr-b",
  "hsppr-static-optout-tag",
  "page:/rigorous/hs-ppr/static-optout",
  "hsppr-l2-layout-tag",
  "layout:/rigorous/hs-ppr/nested",
  "hsppr-nested-page-tag",
  "page:/rigorous/hs-ppr/nested",
  "page:/rigorous/hs-ppr/ttl-ppr",
  "ts-l1-layout-tag",
  "layout:/rigorous/triple",
  "ts-tag-layout-shell-slot",
  "ts-ppr-a-tag",
  "page:/rigorous/triple",
  "ts-tag-ppr-a-shell-slot",
  "ts-tag-ppr-a-ttl-shell",
  "ts-tag-ppr-a-hole-slot",
  "ts-tag-ppr-a-ttl-hole",
  "ts-tag-hole-nested-inner",
  "ts-tag-hole-nested-outer",
  "ts-ppr-b-tag",
  "page:/rigorous/triple/ppr-b",
  "ts-tag-ppr-b-shell-slot",
  "ts-tag-ppr-b-hole-slot",
  "ts-static-a-tag",
  "page:/rigorous/triple/static-a",
  "ts-tag-static-a-slot",
  "ts-static-b-tag",
  "page:/rigorous/triple/static-b",
  "ts-tag-static-b-slot",
  "ts-l2-layout-tag",
  "layout:/rigorous/triple/nested",
  "ts-tag-nested-layout-slot",
  "ts-nested-ppr-page-tag",
  "page:/rigorous/triple/nested",
  "ts-tag-nested-ppr-shell-slot",
  "ts-tag-nested-ppr-hole-slot",
  "ts-nested-static-child-tag",
  "page:/rigorous/triple/nested/static-child",
  "ts-tag-nested-static-slot",
];

export async function rigorousGetState(): Promise<RigorousState> {
  return getRigorousState();
}

export async function rigorousMutateState(
  patch: Partial<RigorousState>
): Promise<RigorousState> {
  return mutateRigorousState(patch);
}

export async function rigorousBumpKeys(
  keys: (keyof RigorousState)[],
  delta = 1
): Promise<RigorousState> {
  return bumpRigorousKeys(keys, delta);
}

export async function rigorousResetState(): Promise<RigorousState> {
  const s = resetRigorousState();
  for (const tag of RESET_TAGS) {
    updateTag(tag);
  }
  return s;
}

export async function rigorousWarmBaseline(): Promise<RigorousState> {
  const s = resetRigorousState();
  await warmNextUseCacheBaseline();
  return s;
}

export async function rigorousRevalidateTag(tag: string) {
  updateTag(tag);
  return { ok: true as const, tag };
}

export async function rigorousRevalidatePage(path: string) {
  updateTag(`page:${path}`);
  return { ok: true as const, path };
}

export async function rigorousRevalidateLayout(path: string) {
  updateTag(`layout:${path}`);
  return { ok: true as const, path };
}

export async function rigorousRevalidatePath(path: string) {
  updateTag(`subtree:${path}`);
  updateTag(`layout:${path}`);
  updateTag(`page:${path}`);
  return { ok: true as const, path };
}

export async function rigorousNextRefreshSlot(idOrTag: string) {
  updateTag(`slot:${idOrTag}`);
  updateTag(idOrTag);
  return { ok: true as const, idOrTag };
}

export async function rigorousSlotServerPing(label: string) {
  const next = bumpRigorousKeys(["serverActionPingCount"]);
  return {
    ok: true as const,
    pong: `pong:${label}:#${next.serverActionPingCount}`,
    pingCount: next.serverActionPingCount,
  };
}
