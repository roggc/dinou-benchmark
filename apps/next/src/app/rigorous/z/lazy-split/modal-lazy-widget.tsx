"use client";

import { useState } from "react";

const MODAL_CANARY = "Z102_MODAL_LAZY_CHUNK_CANARY_9917";

export default function ModalLazyWidget() {
  const [count, setCount] = useState(0);
  return (
    <div id="z102-modal-widget" data-canary={MODAL_CANARY}>
      <span id="z102-modal-label">Modal Chunk Loaded</span>
      <button id="z102-modal-btn" type="button" onClick={() => setCount((c) => c + 1)}>
        Bump Modal
      </button>
      <span id="z102-modal-count">{count}</span>
    </div>
  );
}
