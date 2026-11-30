import { Link } from "dinou";

export default function Z103PublicPage() {
  return (
    <section id="z103-public-page" style={{ padding: 12 }}>
      <h2>Z103 Public Landing</h2>
      <nav style={{ display: "flex", gap: 12, marginTop: 8 }}>
        <Link id="link-z103-protected" href="/rigorous/z/mw-gate/protected">
          Go Protected
        </Link>
        <Link id="link-z103-protected-prefetch" href="/rigorous/z/mw-gate/protected" prefetch>
          Go Protected (Prefetch)
        </Link>
        <Link id="link-z103-login" href="/rigorous/z/mw-gate/login">
          Go Login
        </Link>
      </nav>
    </section>
  );
}
