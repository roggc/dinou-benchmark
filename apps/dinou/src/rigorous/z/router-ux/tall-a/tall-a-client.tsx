"use client";

import {
  Link,
  useNavigationLoading,
  useRouter,
  useSearchParams,
  type DinouLinkTarget,
} from "dinou";

export function Z95TallAClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const isPending = useNavigationLoading();
  const tab = sp.get("tab") || "1";

  return (
    <div id="z95-tall-a" style={{ minHeight: "2600px", padding: 16 }}>
      <h1>Z95 Tall A</h1>
      <div
        id="z95-floating-bar"
        style={{
          position: "fixed",
          top: 8,
          right: 8,
          zIndex: 9999,
          background: "#111",
          color: "#fff",
          padding: 10,
          borderRadius: 6,
          display: "flex",
          flexDirection: "column",
          gap: 6,
          fontSize: 12,
        }}
      >
        <div>
          Tab: <span id="z95-active-tab">{tab}</span> | Nav:{" "}
          <span id="z95-nav-loading">{isPending ? "pending" : "idle"}</span>
        </div>
        <Link id="link-z95-scroll-false" href={"/rigorous/z/router-ux/tall-a?tab=2" as DinouLinkTarget} scroll={false}>
          Tab 2 (scroll=false)
        </Link>
        <button
          id="btn-z95-push-scroll-false"
          type="button"
          onClick={() =>
            router.push("/rigorous/z/router-ux/tall-a?tab=3" as DinouLinkTarget, {
              scroll: false,
            })
          }
        >
          Push Tab 3 (scroll=false)
        </button>
        <Link id="link-z95-to-tall-b" href={"/rigorous/z/router-ux/tall-b" as DinouLinkTarget} prefetch={false}>
          To Tall B
        </Link>
        <Link
          id="link-z95-to-hash"
          href={"/rigorous/z/router-ux/tall-b#z95-anchor-bottom" as DinouLinkTarget}
          prefetch={false}
        >
          To Tall B #anchor
        </Link>
        <Link
          id="link-z95-slow-redir"
          href={"/rigorous/z/router-ux/slow-redirect" as DinouLinkTarget}
          prefetch={false}
        >
          Slow Redirect (1.2s)
        </Link>
        <Link
          id="link-z95-fast-target"
          href={"/rigorous/z/router-ux/fast-target" as DinouLinkTarget}
          prefetch={false}
        >
          Fast Target
        </Link>
        <Link
          id="link-z95-flaky"
          href={"/rigorous/z/router-ux/flaky" as DinouLinkTarget}
          prefetch={false}
        >
          Flaky Route
        </Link>
      </div>
      <div style={{ height: "2400px" }}>Tall A Spacer</div>
      <div id="z95-tall-a-bottom">Tall A Bottom</div>
    </div>
  );
}
