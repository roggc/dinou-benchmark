"use client";

export default function CubeEdgeRacesError({ error }: { error?: Error & { digest?: string } }) {
  return (
    <div id="cube-er-err-view" style={{ border: "2px solid #b91c1c", padding: 10 }}>
      <h3>Error Boundary — Edge Races</h3>
      <div id="cube-er-err-msg">{error?.message ?? "Unknown error"}</div>
      {/* Next.js error.tsx MUST be a Client Component and cannot render a Server Component cache slot */}
    </div>
  );
}
