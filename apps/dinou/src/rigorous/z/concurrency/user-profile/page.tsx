import { getContext } from "dinou";
import { sleep } from "@/shared/lib/data";
import { Z93CaptureClient } from "../capture-client";

function jitterMs(seed: string, minMs: number, spanMs: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return minMs + (h % spanMs);
}

export default async function Z93UserProfilePage() {
  const ctx = getContext();
  const sessionId = String(ctx?.req?.cookies?.z93_session || "anon");
  const tenant = String(ctx?.req?.headers?.["x-z93-tenant"] || "none");
  const nonce = String(ctx?.req?.query?.nonce || "none");
  await sleep(jitterMs(sessionId + nonce, 5, 35));
  ctx?.res?.cookie("z93_echo_session", sessionId, { path: "/" });
  ctx?.res?.setHeader("x-z93-echo-tenant", tenant);

  return (
    <div id="z93-user-profile">
      <div id="z93-up-marker">
        {`UP[${sessionId}|${tenant}|${nonce}]`}
      </div>
      <Z93CaptureClient />
    </div>
  );
}
