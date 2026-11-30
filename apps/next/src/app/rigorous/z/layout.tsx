import type { ReactNode } from "react";
import { RigorousControls } from "../rigorous-controls";

export default function SeriesZLayout({ children }: { children: ReactNode }) {
  return (
    <div id="series-z-layout">
      <RigorousControls suite="series-z" links={[]} />
      {children}
    </div>
  );
}
