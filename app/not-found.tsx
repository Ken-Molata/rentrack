import { DashboardButton, ErrorPage } from "@/components/ErrorPage";
import { LANDING } from "@/lib/rbac";
import { readSession } from "@/lib/session";

export default async function NotFound() {
  const { user } = await readSession();
  return (
    <ErrorPage code="404" tone="slate" icon="search" title="Page not found"
      action={<DashboardButton href={user ? LANDING[user.role] : "/login"} label="Back to dashboard" />}>
      The unit, vendor or page may have been moved or archived.
    </ErrorPage>
  );
}
