"use client";

import { useState } from "react";
import { z93EchoSessionAction, z93RevalidateCatalogAction } from "./actions";

export function Z93CaptureClient() {
  const [sfOut, setSfOut] = useState("idle");
  const [revalOut, setRevalOut] = useState("idle");
  return (
    <div id="z93-capture-controls" style={{ marginTop: 8 }}>
      <button
        id="btn-z93-sf-capture"
        type="button"
        onClick={async () => {
          const res = await z93EchoSessionAction("storm-arg");
          setSfOut(JSON.stringify(res));
        }}
      >
        Echo Session SF
      </button>
      <button
        id="btn-z93-reval-cat"
        type="button"
        onClick={async () => {
          const res = await z93RevalidateCatalogAction(777);
          setRevalOut(JSON.stringify(res));
        }}
      >
        Revalidate Catalog
      </button>
      <pre id="z93-sf-out">{sfOut}</pre>
      <pre id="z93-reval-out">{revalOut}</pre>
    </div>
  );
}
