import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function SettingsHole() {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-settings-hole">
      Settings Hole Seq: <span id="cube-grp-settings-hole-seq">{s.cubeGrpSettingsHoleSeq}</span> | v:{" "}
      <span id="cube-grp-settings-hole-v">{v}</span>
    </div>
  );
}

export default function CubeGroupSettingsPage() {
  const s = getRigorousState();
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
