"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { RigorousState } from "@/shared/lib/rigorous-state";
import {
  rcMutateAndRevalLayout,
  rcMutateAndRevalPage,
  rcMutateAndRevalPath,
  rcMutateAndRevalTag,
  rcMutateRevalAndRedirect,
} from "./actions";

declare global {
  interface Window {
    __CUBE_RC_ACTIONS__?: {
      mutateAndRevalPage: (target: string, patch: Partial<RigorousState>) => Promise<unknown>;
      mutateAndRevalPath: (target: string, patch: Partial<RigorousState>) => Promise<unknown>;
      mutateRevalAndRedirect: (target: string, patch: Partial<RigorousState>) => Promise<unknown>;
      mutateAndRevalTag: (tag: string, patch: Partial<RigorousState>) => Promise<unknown>;
      mutateAndRevalLayout: (layoutPath: string, patch: Partial<RigorousState>) => Promise<unknown>;
    };
  }
}

export function RcBridge() {
  useEffect(() => {
    window.__CUBE_RC_ACTIONS__ = {
      mutateAndRevalPage: (target, patch) => rcMutateAndRevalPage(target, patch),
      mutateAndRevalPath: (target, patch) => rcMutateAndRevalPath(target, patch),
      mutateRevalAndRedirect: (target, patch) => rcMutateRevalAndRedirect(target, patch),
      mutateAndRevalTag: (tag, patch) => rcMutateAndRevalTag(tag, patch),
      mutateAndRevalLayout: (layoutPath, patch) => rcMutateAndRevalLayout(layoutPath, patch),
    };
  }, []);

  return (
    <nav
      id="cube-rc-nav"
      style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8, marginBottom: 8 }}
    >
      <Link id="link-rc-ppr-a" href="/rigorous/cube/router-coherence/ppr-a">
        RC PPR A
      </Link>
      <Link id="link-rc-static-b" href="/rigorous/cube/router-coherence/static-b" prefetch={true}>
        RC Static B
      </Link>
      <Link id="link-rc-dyn-c" href="/rigorous/cube/router-coherence/dyn-c">
        RC Dyn C
      </Link>
      <Link id="link-rc-sub-layout" href="/rigorous/cube/router-coherence/sub-layout">
        RC Sub Layout
      </Link>
    </nav>
  );
}
