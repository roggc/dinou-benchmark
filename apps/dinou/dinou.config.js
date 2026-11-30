export default {
  plugins: [
    {
      name: "tune-keepalive",
      configureServer({ server, use }) {
        server.keepAliveTimeout = 65000;
        server.headersTimeout = 66000;

        if (process.env.DIAGNOSE !== "1") return;

        let received = 0;
        let finished = 0;
        let maxDurationMs = 0;
        let slowOver1s = 0;
        let totalDurationMs = 0;
        let topSlowInsideNode = [];

        let testStartTime = 0;
        let totalConnections = 0;
        let maxWaitBeforeFirstReqMs = 0;
        let maxSocketAcceptedRelMs = 0;
        let slowFirstReqs = [];
        let activeSocketsSet = new Set();

        server.on("connection", (socket) => {
          totalConnections++;
          const now = Date.now();
          socket._acceptedAt = now;
          socket._acceptedRelMs = testStartTime ? Math.max(0, now - testStartTime) : 0;
          socket._reqCount = 0;
          if (socket._acceptedRelMs > maxSocketAcceptedRelMs) {
            maxSocketAcceptedRelMs = socket._acceptedRelMs;
          }
        });

        use((req, res, next) => {
          if (req.url === "/__stats") {
            res.statusCode = 200;
            res.setHeader("content-type", "application/json");
            res.end(
              JSON.stringify({
                received,
                finished,
                inFlight: received - finished,
                maxDurationMs,
                avgDurationMs: finished > 0 ? (totalDurationMs / finished).toFixed(2) : 0,
                slowOver1s,
                topSlowInsideNode: topSlowInsideNode.sort((a, b) => b.durationMs - a.durationMs).slice(0, 5),
                totalConnections,
                activeSocketsWithReqs: activeSocketsSet.size,
                maxSocketAcceptedRelMs,
                maxWaitBeforeFirstReqMs,
                slowFirstReqs: slowFirstReqs.sort((a, b) => b.waitMs - a.waitMs).slice(0, 10),
              })
            );
            return;
          }
          if (req.url === "/__reset_stats") {
            testStartTime = Date.now();
            received = 0;
            finished = 0;
            maxDurationMs = 0;
            slowOver1s = 0;
            totalDurationMs = 0;
            topSlowInsideNode = [];
            totalConnections = 0;
            maxSocketAcceptedRelMs = 0;
            maxWaitBeforeFirstReqMs = 0;
            slowFirstReqs = [];
            activeSocketsSet = new Set();
            res.statusCode = 200;
            res.end("ok");
            return;
          }

          const reqStart = Date.now();
          const socket = req.socket;
          if (socket) {
            activeSocketsSet.add(socket);
            socket._reqCount = (socket._reqCount || 0) + 1;
            if (socket._reqCount === 1 && socket._acceptedAt) {
              const waitMs = reqStart - socket._acceptedAt;
              if (waitMs > maxWaitBeforeFirstReqMs) {
                maxWaitBeforeFirstReqMs = waitMs;
              }
              if (waitMs > 1000) {
                slowFirstReqs.push({
                  url: req.url,
                  waitMs,
                  acceptedRelMs: socket._acceptedRelMs,
                });
              }
            }
          }

          received++;

          res.on("finish", () => {
            finished++;
            const duration = Date.now() - reqStart;
            totalDurationMs += duration;
            if (duration > maxDurationMs) {
              maxDurationMs = duration;
            }
            if (duration > 1000) {
              slowOver1s++;
            }
            if (duration > 100) {
              topSlowInsideNode.push({ url: req.url, durationMs: duration });
              if (topSlowInsideNode.length > 20) {
                topSlowInsideNode.sort((a, b) => b.durationMs - a.durationMs);
                topSlowInsideNode = topSlowInsideNode.slice(0, 10);
              }
            }
          });

          next();
        });
      },
    },
    {
      name: "cube-tenant-ctx",
      onRequest(request, rootContext) {
        const pathname = new URL(request.url).pathname;
        if (
          !pathname.includes("/rigorous/cube/plugin-ctx") &&
          !pathname.startsWith("/____rsc_slot____")
        ) {
          return;
        }
        const headerTenant = request.headers.get("x-cube-tenant");
        let cookieTenant = "";
        const rawCookie = request.headers.get("cookie") || "";
        if (rawCookie) {
          const m = rawCookie.match(/(?:^|;\s*)cube_tenant=([^;]+)/);
          if (m) cookieTenant = decodeURIComponent(m[1]);
        }
        const tenant = headerTenant || cookieTenant || "";
        if (tenant) {
          rootContext.cubePluginTenant = tenant;
          if (rootContext.req) {
            rootContext.req.cubeTraceId = `trace-${tenant}`;
          }
        }
      },
    },
    {
      name: "cube-webhook-reval",
      async onRequest(request) {
        const pathname = new URL(request.url).pathname;
        if (pathname !== "/api/cube-webhook" || request.method !== "POST") {
          return;
        }
        try {
          const body = await request.json();
          const stateSym = Symbol.for("bench.rigorous.state.v1");
          if (body?.mutate && typeof body.mutate === "object" && globalThis[stateSym]) {
            Object.assign(globalThis[stateSym], body.mutate);
          }
          const api = globalThis[Symbol.for("dinou.revalidation.api")];
          if (!api) {
            return Response.json({ ok: false, error: "revalidation api missing" }, { status: 500 });
          }
          const op = String(body?.op || "");
          const target = String(body?.target || "");
          if (op === "tag") await api.revalidateTag(target);
          else if (op === "layout") await api.revalidateLayout(target);
          else if (op === "page") await api.revalidatePage(target);
          else if (op === "path") await api.revalidatePath(target);
          else return Response.json({ ok: false, error: `unknown op: ${op}` }, { status: 400 });
          return Response.json({ ok: true, surface: "dinou-plugin-webhook", op, target });
        } catch (err) {
          return Response.json({ ok: false, error: String(err?.message || err) }, { status: 500 });
        }
      },
    },
    {
      name: "cube-http-head-headers",
      onRequest(request, rootContext) {
        const pathname = new URL(request.url).pathname;
        const isHeadProbe = request.headers.get("x-cube-head-probe") === "1";
        const isHhh = pathname.includes("/rigorous/cube/http-head-headers");
        const isMisProbe = isHeadProbe && pathname.includes("/rigorous/cube/mid-isr-status");
        if (!isHhh && !isMisProbe) {
          return;
        }
        rootContext?.res?.setHeader?.("X-Cube-Plugin-Hdr", "cube-plugin-ok");
        if (pathname.endsWith("/http-head-headers/static-cached")) {
          rootContext?.res?.setHeader?.("X-Cube-Static-Hdr", "static-hdr-v1");
          rootContext?.res?.setHeader?.(
            "Cache-Control",
            "public, max-age=60, stale-while-revalidate=300"
          );
        } else if (pathname.endsWith("/http-head-headers/ppr-pure")) {
          rootContext?.res?.setHeader?.("X-Cube-Ppr-Hdr", "ppr-hdr-v1");
          rootContext?.res?.setHeader?.("Cache-Control", "public, max-age=30");
        } else if (pathname.endsWith("/http-head-headers/dynamic-vary")) {
          rootContext?.res?.setHeader?.("X-Cube-Dyn-Hdr", "dyn-hdr-v1");
          rootContext?.res?.setHeader?.("Vary", "Accept-Language");
        }
      },
    },
    {
      name: "z103-mw-auth-gate",
      onRequest(request, rootContext) {
        const reqUrl = new URL(request.url);
        const rawPath = reqUrl.pathname;
        const logicalPath = rootContext?.req?.path || rawPath;
        const rawCookie = request.headers.get("cookie") || "";
        const isAuthed = /(?:^|;\s*)z103_auth=valid-session-103(?:;|$)/.test(rawCookie);

        if (logicalPath === "/rigorous/z/mw-gate/api-denied") {
          if (!isAuthed) {
            return new Response("Z103_ACCESS_DENIED", { status: 401 });
          }
          return Response.json({ ok: true, secret: "Z103_API_SECRET_OK" });
        }

        if (rawPath === "/____server_function____" && request.method === "POST") {
          const referer = request.headers.get("referer") || "";
          let refPath = "";
          try {
            refPath = new URL(referer).pathname;
          } catch {}
          if (refPath.startsWith("/rigorous/z/mw-gate/protected") && !isAuthed) {
            return Response.json({ error: "unauthorized" }, { status: 401 });
          }
          return;
        }

        if (logicalPath.startsWith("/rigorous/z/mw-gate/protected") && !isAuthed) {
          const headers = new Headers({
            Location: "/rigorous/z/mw-gate/login?from=protected",
            "Cache-Control": "no-store, no-cache, must-revalidate",
          });
          headers.append("Set-Cookie", "z103_gate_reason=unauth; Path=/");
          return new Response("", { status: 302, headers });
        }
      },
    },
    {
      name: "z104-sse-stream",
      onRequest(request) {
        const pathname = new URL(request.url).pathname;
        if (pathname !== "/api/z104-sse" || request.method !== "GET") {
          return;
        }
        const stateSym = Symbol.for("bench.rigorous.state.v1");
        const encoder = new TextEncoder();
        let timer = null;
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
          const st = globalThis[stateSym];
          if (st) st.z104SseSignalAborted = true;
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
              const st = globalThis[stateSym];
              if (st) st.z104SseTicksProduced = tick;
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
            const st = globalThis[stateSym];
            if (st) st.z104SseCancelCalled = true;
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
      },
    },
    {
      name: "z105-csp-nonce",
      onRequest(request, rootContext) {
        const logicalPath = rootContext?.req?.path || new URL(request.url).pathname;
        if (!logicalPath.startsWith("/rigorous/z/csp-nonce")) {
          return;
        }
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 1) {
          bin += String.fromCharCode(bytes[i]);
        }
        const nonce = btoa(bin);
        const csp = `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self';`;
        rootContext?.res?.setHeader?.("Content-Security-Policy", csp);
      },
    },
  ],
};
