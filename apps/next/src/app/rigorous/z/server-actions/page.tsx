import { cookies } from "next/headers";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { z92ProgressiveFormAction } from "./actions";
import { Z92ServerActionsClient } from "./server-actions-client";

export const instant = false;

export default async function Z92ServerActionsPage() {
  await connection();
  const c = await cookies();
  const s = getRigorousState();
  const cookieA = c.get("z92_session_a")?.value || "(empty)";
  const cookieB = c.get("z92_session_b")?.value || "(cleared)";
  const cookieC = c.get("z92_session_c")?.value || "(empty)";

  return (
    <div id="z92-page" style={{ padding: 16 }}>
      <h1>Z92 React 19 Server Functions</h1>
      <div id="z92-prog-state">
        Count: <span id="z92-prog-count">{s.z92ProgressiveCount}</span> | Last:{" "}
        <span id="z92-prog-last">{s.z92LastProgressiveNote}</span>
      </div>
      <form id="z92-prog-form" action={z92ProgressiveFormAction}>
        <input id="z92-prog-input" name="note" defaultValue="nojs-note-1" />
        <button id="btn-z92-prog-submit" type="submit">
          Submit Progressive
        </button>
      </form>
      <div id="z92-server-cookies" style={{ marginTop: 8 }}>
        A=<span id="z92-cookie-a">{cookieA}</span> | B=
        <span id="z92-cookie-b">{cookieB}</span> | C=
        <span id="z92-cookie-c">{cookieC}</span>
      </div>
      <Z92ServerActionsClient initialTodos={s.z92TodoItems} />
    </div>
  );
}
