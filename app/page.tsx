import { redirect } from "next/navigation";
import { LANDING } from "@/lib/rbac";
import { readSession } from "@/lib/session";

export default async function Home() {
  const { user } = await readSession();
  redirect(user ? LANDING[user.role] : "/login");
}
