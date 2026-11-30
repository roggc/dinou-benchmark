import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { z92ProgressiveFormAction } from "./actions";
import { Z92ServerActionsClient } from "./server-actions-client";

export default function Z92ServerActionsPage() {
  const ctx = getContext();
  const s = getRigorousState();
  const cookies = ctx?.req?.cookies ?? {};
  const cookieA = cookies.z92_session_a || "(empty)";
  const cookieB = cookies.z92_session_b || "(cleared)";
  const cookieC = cookies.z92_session_c || "(empty)";

  return (
    <div id="z92-page" style={{ padding: 16 }}>
      <h1>Z92 React 19 Server Functions</h1>
      <div id="z92-prog-state">
        Count: <span id="z92-prog-count">{s.z92ProgressiveCount}</span> | Last:{" "}
        <span id="z92-prog-last">{s.z92LastProgressiveNote}</span>
      </div>
      <form
        id="z92-prog-form"
        action={z92ProgressiveFormAction as unknown as (fd: FormData) => void}
      >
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
