import { cache } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

export const getErCachedViewer = cache(async (tenant: string) => {
  const s = getRigorousState();
  s.cubeErReactCacheCalls = (s.cubeErReactCacheCalls || 0) + 1;
  const callId = s.cubeErReactCacheCalls;
  await sleep(15);
  return { tenant, callId };
});
