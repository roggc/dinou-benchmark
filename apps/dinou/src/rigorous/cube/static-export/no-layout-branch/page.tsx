import { Link } from "dinou";

export default function CubeStaticExportNoLayoutPage() {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <title>Static Export No-Layout</title>
      </head>
      <body>
        <main id="cube-se-nolayout-page" style={{ padding: 16 }}>
          <div>Static Export No-Layout Page</div>
          <Link id="link-se-nolayout-to-alpha" href="/rigorous/cube/static-export/a">
            Back To Alpha
          </Link>
        </main>
      </body>
    </html>
  );
}
