import { getContext } from "dinou";

export default function Z91ErrSsrRawPage() {
  const ctx = getContext();
  if (ctx?.req?.query?.boom === "1") {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_SSR_RAW");
  }
  return <div id="z91-err-ssr-raw-ok">ok</div>;
}
