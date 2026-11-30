import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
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
  matcher: ["/rigorous/cube/plugin-ctx", "/rigorous/cube/plugin-ctx/:path*"],
};
