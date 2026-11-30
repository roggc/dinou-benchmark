import { getCubeErrL2SubShellState } from "../../../../next-cached-segments";

export default async function CubeErrorThrowL2SubPage() {
  const s = await getCubeErrL2SubShellState();
  return (
    <div id="cube-err-l2-sub" style={{ marginTop: 6 }}>
      Throw L2 Sub Shell Seq:{" "}
      <span id="cube-err-l2-sub-shell-seq">{s.cubeErrL2SubShellSeq}</span>
    </div>
  );
}
