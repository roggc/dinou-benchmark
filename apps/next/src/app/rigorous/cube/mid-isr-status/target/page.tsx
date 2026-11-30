import { getCubeMisTargetState } from "../../../next-cached-segments";

export default async function CubeMidIsrTargetPage() {
  const s = await getCubeMisTargetState();
  return (
    <div id="cube-mis-target" style={{ border: "2px solid #2563eb", padding: 12 }}>
      <h3>Mid-ISR Redirect Destination</h3>
      <div>
        MIS Target Shell (3600s) Seq:{" "}
        <span id="cube-mis-target-seq">{s.cubeMisTargetSeq}</span>
      </div>
    </div>
  );
}
