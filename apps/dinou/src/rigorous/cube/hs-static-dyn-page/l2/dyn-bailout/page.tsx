import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsSdpDynBailoutPage() {
  const ctx = getContext();
  const rawUser = ctx?.req?.cookies?.sdp_user;
  void ctx?.req?.headers?.["user-agent"];
  const user = typeof rawUser === "string" && rawUser ? rawUser : "sdp-guest";
  const s = getRigorousState();
  return (
    <div id="cube-hssdp-dyn-bailout-page">
      <h3>SDP Dynamic Implicit Bailout Page (cookie/header)</h3>
      <p>
        Dyn Bailout Seq: <span id="cube-hssdp-dyn-bailout-seq">{s.cubeHsSdpDynBailoutSeq}</span> |
        User: <span id="cube-hssdp-dyn-bailout-user">{user}</span>
      </p>
    </div>
  );
}
