import { getRigorousState } from "@/shared/lib/rigorous-state";
import { Z102LazyHostClient } from "../lazy-host-client";

export default function Z102LazySsrPage() {
  const s = getRigorousState();
  return (
    <div id="z102-ssr-page">
      <h2>Z102 React.lazy SSR</h2>
      <Z102LazyHostClient token={`ssr:${s.z102Seq}`} />
    </div>
  );
}
