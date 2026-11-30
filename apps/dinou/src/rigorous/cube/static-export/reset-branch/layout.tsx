import type { ReactNode } from "react";
import { Link } from "dinou";

export default function CubeStaticExportResetLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <title>Static Export Reset Layout</title>
      </head>
      <body>
        <main id="cube-se-reset-layout" style={{ padding: 16 }}>
          <div>Static Export Reset Layout Shell</div>
          <nav style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <Link id="link-se-reset-to-nolayout" href="/rigorous/cube/static-export/no-layout-branch">
              To No-Layout
            </Link>
            <Link id="link-se-reset-to-alpha" href="/rigorous/cube/static-export/a">
              Back To Alpha
            </Link>
          </nav>
          {children}
        </main>
      </body>
    </html>
  );
}
