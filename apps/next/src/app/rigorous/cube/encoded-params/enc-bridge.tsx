"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  encRevalidatePathRaw,
  encRevalidateRelLayout,
  encRevalidateRelPage,
} from "./actions";

declare global {
  interface Window {
    __CUBE_ENC_ACTIONS__?: {
      revalidateRelPage: () => Promise<unknown>;
      revalidateRelLayout: () => Promise<unknown>;
      revalidatePathRaw: (target: string) => Promise<unknown>;
    };
  }
}

export function EncBridge() {
  useEffect(() => {
    window.__CUBE_ENC_ACTIONS__ = {
      revalidateRelPage: () => encRevalidateRelPage(),
      revalidateRelLayout: () => encRevalidateRelLayout(),
      revalidatePathRaw: (target) => encRevalidatePathRaw(target),
    };
  }, []);

  return (
    <nav id="cube-enc-nav" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
      <Link
        id="link-enc-cafe"
        href="/rigorous/cube/encoded-params/caf%C3%A9/cr%C3%A8me%20br%C3%BBl%C3%A9e"
      >
        Enc Cafe
      </Link>
      <Link
        id="link-enc-hello"
        href="/rigorous/cube/encoded-params/hello%20world/c%2B%2B%20guide"
      >
        Enc Hello
      </Link>
      <Link
        id="link-enc-tokyo"
        href="/rigorous/cube/encoded-params/%E6%9D%B1%E4%BA%AC/ramen%20bowl"
      >
        Enc Tokyo
      </Link>
    </nav>
  );
}
