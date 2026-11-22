import { getPprMixedStaticPageState } from "../../../next-cached-segments";

export default async function PprMixedStaticPage() {
  const s = await getPprMixedStaticPageState();
  return (
    <div id="ppr-mixed-static-page">
      <h3>Mixed-PPR Static Page (ppr=false under L2 ppr=true under L1 ppr=false)</h3>
      <p>
        Static Page Seq: <span id="ppr-mixed-static-page-seq">{s.pprMixedStaticPageSeq}</span>
      </p>
    </div>
  );
}
