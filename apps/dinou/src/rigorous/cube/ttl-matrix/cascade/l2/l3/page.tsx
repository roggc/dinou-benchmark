import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeTtlCasPage() {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-cas-page" style={{ marginTop: 6 }}>
      TTL Cascade Page (3600s): <span id="cube-ttl-cas-page-seq">{s.cubeTtlCasPageSeq}</span>
    </div>
  );
}
