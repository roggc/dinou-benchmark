import { ClientRedirect, getContext } from "dinou";

export default function Z91ClientRedirectPage() {
  const ctx = getContext();
  const raw = ctx?.req?.query?.to;
  const to = typeof raw === "string" ? raw : "/";
  return <ClientRedirect to={to} />;
}
