import { getHsAsymStaticPageState } from "../../../next-cached-segments";

export default async function HsAsymStaticPage() {
  const s = await getHsAsymStaticPageState();
  return (
    <div id="hs-asym-static-page">
      <h3>Asymmetric Static Page (revalidate=3600)</h3>
      <p>
        Static Page Seq: <span id="hs-asym-static-page-seq">{s.hsAsymStaticPageSeq}</span>
      </p>
    </div>
  );
}
