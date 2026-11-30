import { getCubeErNfSlotState } from "../../next-cached-segments";

async function ErNfSlotInner() {
  const s = await getCubeErNfSlotState();
  return (
    <div id="cube-er-nf-slot-box">
      ER 404 Slot Seq: <span id="cube-er-nf-slot-seq">{s.cubeErNfSlotSeq}</span>
    </div>
  );
}

export default function CubeEdgeRacesNotFound() {
  return (
    <div id="cube-er-404-view" style={{ border: "2px solid #dc2626", padding: 10 }}>
      <h3>404 — Edge Races Not Found</h3>
      <ErNfSlotInner />
    </div>
  );
}
