import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeMidIsrNotFoundView() {
  const s = getRigorousState();
  return (
    <div id="cube-mis-404-view" style={{ border: "2px solid #dc2626", padding: 12 }}>
      <h2>404 — Mid-ISR Resource Unpublished</h2>
      <p>
        MIS 404 View Seq: <span id="cube-mis-404-seq">{s.cubeMis404ViewSeq}</span>
      </p>
    </div>
  );
}
