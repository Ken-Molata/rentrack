import { redirect } from "next/navigation";
import { LANDING } from "@/lib/rbac";
import { readSession } from "@/lib/session";

export default async function Home() {
  const { user } = await readSession();
  // Visitors start on the public units page (they can apply from there); signed-in users go to their dashboard.
  redirect(user ? LANDING[user.role] : "/units");
}
