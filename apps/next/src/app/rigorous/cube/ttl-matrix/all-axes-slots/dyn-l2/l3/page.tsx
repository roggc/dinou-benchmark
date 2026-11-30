import { Suspense } from "react";
import { connection } from "next/server";
import { sleep } from "@/shared/lib/data";
import {
  getCubeTtlAllPageHoleSlotState,
  getCubeTtlAllPageShellSlotState,
  getCubeTtlAllPageShellState,
} from "../../../../../next-cached-segments";

async function TtlAllPageShellSlot() {
  const s = await getCubeTtlAllPageShellSlotState();
  return (
    <div id="cube-ttl-all-page-slot-box">
      All-Axes Page Shell Slot (1s):{" "}
      <span id="cube-ttl-all-page-slot-seq">{s.cubeTtlAllPageShellSlotSeq}</span>
    </div>
  );
}

async function TtlAllPageHoleSlot() {
  const s = await getCubeTtlAllPageHoleSlotState();
  return (
    <div id="cube-ttl-all-hole-slot-box">
      All-Axes Page Hole Slot (1s):{" "}
      <span id="cube-ttl-all-hole-slot-seq">{s.cubeTtlAllPageHoleSlotSeq}</span>
    </div>
  );
}

async function TtlAllPprHole() {
  await connection();
  await sleep(15);
  return (
    <div id="cube-ttl-all-hole">
      <TtlAllPageHoleSlot />
    </div>
  );
}

export default async function CubeTtlAllAxesPage() {
  const s = await getCubeTtlAllPageShellState();
  return (
    <div id="cube-ttl-all-page" style={{ marginTop: 6 }}>
      <div>
        All-Axes Page Shell (3600s):{" "}
        <span id="cube-ttl-all-page-shell-seq">{s.cubeTtlAllPageShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-ttl-all-page-slot-box">Loading page slot...</div>}>
        <TtlAllPageShellSlot />
      </Suspense>
      <Suspense fallback={<div>Loading all-axes hole...</div>}>
        <TtlAllPprHole />
      </Suspense>
    </div>
  );
}
