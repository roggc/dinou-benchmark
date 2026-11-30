import { DinouCacheSlot } from "dinou/server";
import { Z97SoakClient } from "./soak-client";

function Z97SoakSlotBody({ id }: { id: string }) {
  return <div id="z97-soak-slot">{`SLOT:${id}`}</div>;
}

export default function Z97SoakPage({
  params,
}: {
  params: { id: string };
}) {
  const id = String(params?.id || "0");
  const num = Number.parseInt(id, 10);
  const nextId = Number.isFinite(num) ? String(num + 1) : "1";

  return (
    <div id="z97-soak-page" style={{ padding: 16 }}>
      <div id="z97-soak-id">{`SOAK:${id}`}</div>
      <DinouCacheSlot
        id={`z97-soak-slot-${id}`}
        tags={[`z97-soak-tag-${id}`]}
        revalidate={3600}
      >
        <Z97SoakSlotBody id={id} />
      </DinouCacheSlot>
      <Z97SoakClient id={id} nextId={nextId} />
    </div>
  );
}
