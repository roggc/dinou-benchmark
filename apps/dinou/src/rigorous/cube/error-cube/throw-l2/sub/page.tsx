import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeErrorThrowL2SubPage() {
  const s = getRigorousState();
  return (
    <div id="cube-err-l2-sub" style={{ marginTop: 6 }}>
      Throw L2 Sub Shell Seq:{" "}
      <span id="cube-err-l2-sub-shell-seq">{s.cubeErrL2SubShellSeq}</span>
    </div>
  );
}
