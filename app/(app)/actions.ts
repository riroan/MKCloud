"use server";

import { redirect } from "next/navigation";
import { clearSessionCookie } from "@/lib/session-cookie";

export async function logoutAction() {
  await clearSessionCookie();
  redirect("/login");
}
