import { Link, type DinouLinkTarget } from "dinou";

export default function Z100PageA() {
  return (
    <>
      <title>Z100 Title A</title>
      <meta name="description" content="Z100 Desc A" />
      <div id="z100-page-a" style={{ padding: 16 }}>
        Z100 Page A
        <div>
          <Link
            id="link-z100-to-crash"
            href={"/rigorous/z/err-title/crash" as DinouLinkTarget}
            prefetch={false}
          >
            Trigger Crash Boundary
          </Link>
        </div>
      </div>
    </>
  );
}
