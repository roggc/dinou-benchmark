import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

export default function CubeTtlMidIsrBailoutPage() {
  const s = getRigorousState();
  let probe = "static";
  if (s.cubeTtlTriggerBailout) {
    const ctx = getContext();
    const raw = ctx?.req?.headers?.["x-ttl-probe"];
    probe = typeof raw === "string" && raw ? raw : "dyn-missing";
  }
  return (
    <section id="cube-ttl-bailout" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-bailout" />
      <div>
        TTL Mid-ISR Bailout Seq: <span id="cube-ttl-bailout-seq">{s.cubeTtlBailoutSeq}</span> |
        Probe: <span id="cube-ttl-bailout-probe">{probe}</span>
      </div>
    </section>
  );
}
