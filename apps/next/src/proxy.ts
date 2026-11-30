import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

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
  ],
};
