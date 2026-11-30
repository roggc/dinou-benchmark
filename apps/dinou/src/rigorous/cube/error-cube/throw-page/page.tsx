import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeErrorThrowPage() {
  const s = getRigorousState();
  if (s.cubeErrThrowPage) {
    throw new Error("CUBE_ERR_PAGE_BOOM");
  }
  return (
    <div id="cube-err-throw-page-ok" style={{ marginTop: 8 }}>
      Throw Page Healthy! Seq: <span id="cube-err-throw-page-seq">{s.cubeErrThrowPageSeq}</span>
    </div>
  );
}
