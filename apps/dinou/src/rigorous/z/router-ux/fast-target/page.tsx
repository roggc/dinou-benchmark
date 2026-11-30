import { Link, type DinouLinkTarget } from "dinou";

export default function Z95FastTargetPage() {
  return (
    <div id="z95-fast-target" style={{ padding: 16 }}>
      FAST_TARGET_OK
      <div>
        <Link id="link-z95-back-talla" href={"/rigorous/z/router-ux/tall-a" as DinouLinkTarget}>
          Back to Tall A
        </Link>
      </div>
    </div>
  );
}
