import { getRigorousState } from "@/shared/lib/rigorous-state";

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  let tick = 0;

  const stopTimer = () => {
    closed = true;
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const onSignalAbort = () => {
    getRigorousState().z104SseSignalAborted = true;
    stopTimer();
  };

  if (request.signal) {
    if (request.signal.aborted) {
      onSignalAbort();
    } else {
      request.signal.addEventListener("abort", onSignalAbort, { once: true });
    }
  }

  const stream = new ReadableStream({
    start(controller) {
      const emitTick = () => {
        if (closed) return;
        tick += 1;
        getRigorousState().z104SseTicksProduced = tick;
        try {
          controller.enqueue(encoder.encode(`data: {"tick":${tick}}\n\n`));
        } catch {
          stopTimer();
          return;
        }
        if (tick >= 40) {
          stopTimer();
          try {
            controller.close();
          } catch {}
        }
      };
      emitTick();
      timer = setInterval(emitTick, 80);
    },
    cancel() {
      getRigorousState().z104SseCancelCalled = true;
      stopTimer();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
