import { getCubeTtlCasPageState } from "../../../../../next-cached-segments";

export default async function CubeTtlCasPage() {
  const s = await getCubeTtlCasPageState();
  return (
    <div id="cube-ttl-cas-page" style={{ marginTop: 6 }}>
      TTL Cascade Page (3600s): <span id="cube-ttl-cas-page-seq">{s.cubeTtlCasPageSeq}</span>
    </div>
  );
}
