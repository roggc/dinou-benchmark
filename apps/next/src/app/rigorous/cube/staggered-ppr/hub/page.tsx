import { getCubeStagHubState } from "../../../next-cached-segments";

export default async function CubeStaggeredHubPage() {
  const s = await getCubeStagHubState();
  return (
    <div id="cube-stag-hub" style={{ marginTop: 8 }}>
      Staggered Hub Seq: <span id="cube-stag-hub-seq">{s.cubeStagHubSeq}</span>
    </div>
  );
}
