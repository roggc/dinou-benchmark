import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z96ReactCompilerClient } from "./compiler-client";

function Z96SlotBody() {
  const s = getRigorousState();
  return <div id="z96-slot-seq">{s.z96CompilerSlotSeq}</div>;
}

export default function Z96ReactCompilerPage() {
  return (
    <div id="z96-page" style={{ padding: 16 }}>
      <h1>Z96 React Compiler Interoperability</h1>
      <DinouCacheSlot
        id="z96-compiler-slot"
        tags={["z96-compiler-slot-tag"]}
        revalidate={3600}
      >
        <Z96SlotBody />
      </DinouCacheSlot>
      <Z96ReactCompilerClient />
    </div>
  );
}
