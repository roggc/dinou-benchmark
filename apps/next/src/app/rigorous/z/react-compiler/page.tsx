import { Suspense } from "react";
import { connection } from "next/server";
import { getZ96CompilerSlotState } from "../../next-cached-segments";
import { Z96ReactCompilerClient } from "./compiler-client";

export const instant = false;

export default async function Z96ReactCompilerPage() {
  await connection();
  const s = await getZ96CompilerSlotState();
  return (
    <div id="z96-page" style={{ padding: 16 }}>
      <h1>Z96 React Compiler Interoperability</h1>
      <div id="z96-slot-seq">{s.z96CompilerSlotSeq}</div>
      <Suspense fallback={<div>Loading compiler client...</div>}>
        <Z96ReactCompilerClient />
      </Suspense>
    </div>
  );
}
