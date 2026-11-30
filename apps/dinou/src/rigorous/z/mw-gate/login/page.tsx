import { Link, getContext } from "dinou";
import { Z103LoginControls } from "../mw-gate-client";

export default function Z103LoginPage() {
  const ctx = getContext();
  const from = String(ctx?.req?.query?.from || "direct");

  return (
    <section id="z103-login-view" style={{ padding: 12 }}>
      <h2>Z103 Login Gate</h2>
      <div>
        From: <span id="z103-login-from">{from}</span>
      </div>
      <Z103LoginControls />
      <div style={{ marginTop: 8 }}>
        <Link id="link-z103-after-login" href="/rigorous/z/mw-gate/protected">
          Continue to Protected
        </Link>
        {" | "}
        <Link id="link-z103-back-public" href="/rigorous/z/mw-gate/public">
          Back to Public
        </Link>
      </div>
    </section>
  );
}
