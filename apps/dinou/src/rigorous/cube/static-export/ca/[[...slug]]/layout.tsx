import type { ReactNode } from "react";

export default function CubeStaticExportCatchallLayout({
  children,
  params,
}: {
  children: ReactNode;
  params?: { slug?: string[] };
}) {
  const slugKey =
    Array.isArray(params?.slug) && params.slug.length > 0 ? params.slug.join("/") : "root";
  return (
    <div id="cube-se-ca-l2" style={{ border: "1px solid #6a1b9a", padding: 8, marginTop: 8 }}>
      <div>
        Static Export CA Layout: <span id="cube-se-ca-slug">{slugKey}</span>
      </div>
      {children}
    </div>
  );
}
