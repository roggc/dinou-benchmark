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

  // Phase 2 (#47-#61) tags
  "cube-hsalt-l1",
  "layout:/rigorous/cube/hs-alt",
  "cube-hsalt-l3",
  "layout:/rigorous/cube/hs-alt/dyn-l2/static-l3",
  "cube-hsalt-static-page",
  "page:/rigorous/cube/hs-alt/dyn-l2/static-l3",
  "cube-hssdp-l1",
  "layout:/rigorous/cube/hs-static-dyn-page",
  "cube-hssdp-l2",
  "layout:/rigorous/cube/hs-static-dyn-page/l2",
  "cube-hssdp-static-page",
  "page:/rigorous/cube/hs-static-dyn-page/l2",
  "cube-hsimp-l1",
  "layout:/rigorous/cube/hs-implicit-dyn",
  "cube-hsimp-page",
  "page:/rigorous/cube/hs-implicit-dyn/cookie-l2",
  "cube-hsttl-a-l1",
  "layout:/rigorous/cube/hs-ttl/fast-l1",
  "cube-hsttl-a-l2",
  "layout:/rigorous/cube/hs-ttl/fast-l1/l2",
  "cube-hsttl-a-page",
  "page:/rigorous/cube/hs-ttl/fast-l1/l2",
  "cube-hsttl-b-l1",
  "layout:/rigorous/cube/hs-ttl/fast-l2",
  "cube-hsttl-b-l2",
  "layout:/rigorous/cube/hs-ttl/fast-l2/l2",
  "cube-hsttl-b-page",
  "page:/rigorous/cube/hs-ttl/fast-l2/l2",
  "cube-cs-deep-host",
  "page:/rigorous/cube/cs-deep",
  "cube-cs-deep-outer-tag",
  "slot:cube-cs-deep-outer",
  "cube-cs-deep-middle-tag",
  "slot:cube-cs-deep-middle",
  "cube-cs-deep-inner-tag",
  "slot:cube-cs-deep-inner",
  "cube-cs-deep-ttl-outer-tag",
  "slot:cube-cs-deep-ttl-outer",
  "cube-cs-deep-ttl-middle-tag",
  "slot:cube-cs-deep-ttl-middle",
  "cube-cs-deep-ttl-inner-fast-tag",
  "slot:cube-cs-deep-ttl-inner-fast",
  "cube-cs-shared-a-host",
  "page:/rigorous/cube/cs-shared/route-a",
  "cube-cs-shared-b-host",
  "page:/rigorous/cube/cs-shared/route-b",
  "cube-shared-global-tag",
  "slot:cube-shared-global-slot",
  "cube-cs-err-host",
  "page:/rigorous/cube/cs-error",
  "cube-cs-fragile-tag",
  "slot:cube-cs-fragile",
  "cube-cs-healthy-tag",
  "slot:cube-cs-healthy",
  "cube-ppr-stampede-shell",
  "page:/rigorous/cube/ppr-stampede",
  "cube-ppr-edge-shell",
  "page:/rigorous/cube/ppr-hole-edge",
  "cube-xy-l1",
  "layout:/rigorous/cube/pair-xy-asym",
  "cube-xy-l1-slot-tag",
  "slot:cube-xy-l1-slot",
  "cube-xy-dyn-l2-slot-tag",
  "slot:cube-xy-dyn-l2-slot",
  "cube-xy-page",
  "page:/rigorous/cube/pair-xy-asym/dyn-l2",
  "cube-xy-page-slot-tag",
  "slot:cube-xy-page-slot",
  "cube-xz-l1",
  "layout:/rigorous/cube/pair-xz-asym",
  "cube-xz-page",
  "page:/rigorous/cube/pair-xz-asym/dyn-l2",
  "cube-xzttl-l1",
  "layout:/rigorous/cube/pair-xz-ttl",
  "cube-xzttl-l2",
  "layout:/rigorous/cube/pair-xz-ttl/l2",
  "cube-xzttl-page",
  "page:/rigorous/cube/pair-xz-ttl/l2",
  "cube-yz-page",
  "page:/rigorous/cube/pair-yz-nested-hole",
  "cube-yz-hole-outer-tag",
  "slot:cube-yz-hole-outer",
  "cube-yz-hole-inner-tag",
  "slot:cube-yz-hole-inner",
  "cube-yz-hole-inner-ttl-tag",
  "slot:cube-yz-hole-inner-ttl",
  "cube-ta-l1",
  "layout:/rigorous/cube/triple-asym",
  "cube-ta-l1-slot-tag",
  "slot:cube-ta-l1-slot",
  "cube-ta-dyn-l2-slot-tag",
  "slot:cube-ta-dyn-l2-slot",
  "cube-ta-l3",
  "layout:/rigorous/cube/triple-asym/dyn-l2/l3",
  "cube-ta-l3-slot-tag",
  "slot:cube-ta-l3-slot",
  "cube-ta-page",
  "page:/rigorous/cube/triple-asym/dyn-l2/l3",
  "cube-ta-page-shell-slot-tag",
  "slot:cube-ta-page-shell-slot",
  "cube-ta-page-hole-slot-tag",
  "slot:cube-ta-page-hole-slot",
  "cube-shared-all",
  "cube-st-l1",
  "layout:/rigorous/cube/triple-shared-tag",
  "cube-st-slot-only",
  "slot:cube-st-slot",
  "cube-st-unrelated",
  "slot:cube-st-unrelated-slot",
  "cube-st-page",
  "page:/rigorous/cube/triple-shared-tag",
  "cube-st-sibling",
  "page:/rigorous/cube/triple-shared-tag/sibling",

  // Phase 3 (#62, #64, #65, #66) tags
  "cube-isg-l1",
  "layout:/rigorous/cube/isg-param",
  "cube-isg-l1-slot-tag",
  "slot:cube-isg-l1-slot",
  "cube-isg-l2-alpha",
  "layout:/rigorous/cube/isg-param/alpha",
  "cube-isg-l2-slot-tag-alpha",
  "slot:cube-isg-l2-slot-alpha",
  "cube-isg-page-alpha",
  "page:/rigorous/cube/isg-param/alpha",
  "cube-isg-page-slot-tag-alpha",
  "slot:cube-isg-page-slot-alpha",
  "cube-isg-l2-beta",
  "layout:/rigorous/cube/isg-param/beta",
  "cube-isg-l2-slot-tag-beta",
  "slot:cube-isg-l2-slot-beta",
  "cube-isg-page-beta",
  "page:/rigorous/cube/isg-param/beta",
  "cube-isg-page-slot-tag-beta",
  "slot:cube-isg-page-slot-beta",
  "cube-pa-l1",
  "layout:/rigorous/cube/parallel-asym",
  "cube-pa-sidebar-slot-tag",
  "slot:cube-pa-sidebar-slot",
  "cube-pa-page-a",
  "page:/rigorous/cube/parallel-asym/dyn-l2",
  "cube-pa-page-b",
  "page:/rigorous/cube/parallel-asym/tab-b",
  "cube-lc-l1",
  "layout:/rigorous/cube/lifecycle",
  "cube-lc-l1-slot-tag",
  "slot:cube-lc-l1-slot",
  "cube-lc-page",
  "page:/rigorous/cube/lifecycle",
  "cube-lc-page-slot-tag",
  "slot:cube-lc-page-slot",
  "cube-lc-nolayout",
  "page:/rigorous/cube/lifecycle/no-layout-dest",
  "cube-lc-nolayout-slot-tag",
  "slot:cube-lc-nolayout-slot",
  "cube-lc-reset-layout",
  "layout:/rigorous/cube/lifecycle/reset-dest",
  "cube-lc-reset-page",
  "page:/rigorous/cube/lifecycle/reset-dest",
  "cube-lc-reset-slot-tag",
  "slot:cube-lc-reset-slot",
  "cube-nf-l1",
  "layout:/rigorous/cube/ppr-not-found",
  "cube-nf-page",
  "page:/rigorous/cube/ppr-not-found",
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
