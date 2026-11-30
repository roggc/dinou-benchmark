import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z104SkewClient } from "./skew-client";

export default function Z104SkewFuzzPage() {
  const s = getRigorousState();
  return (
    <section id="z104-page" style={{ padding: 12 }}>
      <h2>Z104 Deployment Skew, Fuzz & SSE</h2>
      <Z104SkewClient initialCount={s.z104PingCount} />
    </section>
  );
}
