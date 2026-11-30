export default function CubeStaticExportCatchallPage({
  params,
}: {
  params?: { slug?: string[] };
}) {
  const slugKey =
    Array.isArray(params?.slug) && params.slug.length > 0 ? params.slug.join("/") : "root";
  return (
    <div id="cube-se-ca-page">
      Static Export CA Page: <span id="cube-se-ca-page-slug">{slugKey}</span>
    </div>
  );
}
