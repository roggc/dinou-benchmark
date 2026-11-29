"use client";

import { useSearchParams } from "next/navigation";

export function CubeIsgQueryV() {
  const sp = useSearchParams();
  const v = sp.get("v") || "0";
  return <span id="cube-isg-l2-hole-v">{v}</span>;
}
