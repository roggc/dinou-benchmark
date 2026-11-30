import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeGrpSettingsShellState } from "../../../../next-cached-segments";
import { QueryParamSpan } from "../../../query-param-span";

async function SettingsHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-settings-hole">
      Settings Hole Seq: <span id="cube-grp-settings-hole-seq">{s.cubeGrpSettingsHoleSeq}</span> | v:{" "}
      <QueryParamSpan id="cube-grp-settings-hole-v" name="v" fallback="0" />
    </div>
  );
}

export default async function CubeGroupSettingsPage() {
  const s = await getCubeGrpSettingsShellState();
  return (
    <div id="cube-grp-settings-page" style={{ marginTop: 8 }}>
      <div>
        Settings Page Shell Seq:{" "}
        <span id="cube-grp-settings-shell-seq">{s.cubeGrpSettingsShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading settings hole...</div>}>
        <SettingsHole />
      </Suspense>
    </div>
  );
}
