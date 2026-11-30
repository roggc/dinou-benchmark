import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Series Z (#105): Strict per-request CSP nonce (official Next.js x-nonce + Content-Security-Policy pattern)
  if (pathname === "/rigorous/z/csp-nonce" || pathname.startsWith("/rigorous/z/csp-nonce/")) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    const nonce = btoa(bin);
    const csp = `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self';`;
    const reqHeaders = new Headers(request.headers);
    reqHeaders.set("x-nonce", nonce);
    reqHeaders.set("Content-Security-Policy", csp);
    const res = NextResponse.next({ request: { headers: reqHeaders } });
    res.headers.set("Content-Security-Policy", csp);
    return res;
  }

  // Series Z (#103): Middleware Auth Gate (Direct SSR, Soft Nav RSC & Server Action POST)
  if (pathname.startsWith("/rigorous/z/mw-gate/")) {
    const authCookie = request.cookies.get("z103_auth")?.value ?? "";
    const isAuthed = authCookie === "valid-session-103";

    if (pathname === "/rigorous/z/mw-gate/api-denied") {
      if (!isAuthed) {
        return new NextResponse("Z103_ACCESS_DENIED", { status: 401 });
      }
      return NextResponse.json({ ok: true, secret: "Z103_API_SECRET_OK" });
    }

    if (pathname.startsWith("/rigorous/z/mw-gate/protected") && !isAuthed) {
      if (request.method === "POST") {
        return NextResponse.json({ error: "unauthorized" }, { status: 401 });
      }
      const loginUrl = new URL("/rigorous/z/mw-gate/login?from=protected", request.url);
      const res = NextResponse.redirect(loginUrl, 302);
      res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
      res.cookies.set("z103_gate_reason", "unauth", { path: "/" });
      return res;
    }

    return NextResponse.next();
  }

  // Phase 8 (#89): Custom HTTP response headers via Proxy
  const isHeadProbe = request.headers.get("x-cube-head-probe") === "1";
  if (
    pathname.startsWith("/rigorous/cube/http-head-headers") ||
    (isHeadProbe && pathname.startsWith("/rigorous/cube/mid-isr-status"))
  ) {
    const res = NextResponse.next();
    res.headers.set("X-Cube-Plugin-Hdr", "cube-plugin-ok");
    if (pathname.endsWith("/http-head-headers/static-cached")) {
      res.headers.set("X-Cube-Static-Hdr", "static-hdr-v1");
      res.headers.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    } else if (pathname.endsWith("/http-head-headers/ppr-pure")) {
      res.headers.set("X-Cube-Ppr-Hdr", "ppr-hdr-v1");
      res.headers.set("Cache-Control", "public, max-age=30");
    } else if (pathname.endsWith("/http-head-headers/dynamic-vary")) {
      res.headers.set("X-Cube-Dyn-Hdr", "dyn-hdr-v1");
      res.headers.set("Vary", "Accept-Language");
    }
    return res;
  }

  const headerTenant = request.headers.get("x-cube-tenant");
  const cookieTenant = request.cookies.get("cube_tenant")?.value ?? "";
  const tenant = headerTenant || cookieTenant || "";

  if (!tenant) {
    return NextResponse.next();
  }

  const reqHeaders = new Headers(request.headers);
  reqHeaders.set("x-cube-plugin-tenant", tenant);
  reqHeaders.set("x-cube-trace-id", `trace-${tenant}`);

  return NextResponse.next({
    request: {
      headers: reqHeaders,
    },
  });
}

export const config = {
  matcher: [
    "/rigorous/cube/plugin-ctx",
    "/rigorous/cube/plugin-ctx/:path*",
    "/rigorous/cube/http-head-headers/:path*",
    "/rigorous/cube/mid-isr-status/:path*",
    "/rigorous/z/mw-gate/:path*",
    "/rigorous/z/csp-nonce",
    "/rigorous/z/csp-nonce/:path*",
  ],
};
