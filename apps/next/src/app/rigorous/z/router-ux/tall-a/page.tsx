import { Suspense } from "react";
import { Z95TallAClient } from "./tall-a-client";

export default function Z95TallAPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "2600px" }}>Loading Tall A...</div>}>
      <Z95TallAClient />
    </Suspense>
  );
}
