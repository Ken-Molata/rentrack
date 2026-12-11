import { headers } from "next/headers";
import { DashboardButton, ErrorPage } from "@/components/ErrorPage";
import { LANDING, pageName, ROLE_LABEL } from "@/lib/rbac";
import { readSession } from "@/lib/session";

export default async function Forbidden() {
  const { user } = await readSession();
  const path = (await headers()).get("x-pathname") ?? "";
  const role = user ? ROLE_LABEL[user.role] : "Guest";
  return (
    <ErrorPage code="403" tone="red" icon="lock" title="You don't have access"
      action={<DashboardButton primary href={user ? LANDING[user.role] : "/login"} label="Go to my dashboard" />}>
      Your role ({role}) can&apos;t open {pageName(path)}. The attempt was logged.
    </ErrorPage>
  );
}
