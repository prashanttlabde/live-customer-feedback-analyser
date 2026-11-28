import { notFound } from "next/navigation";
import { getRequestMode } from "./config";

/** Admin pages do not exist in viewer mode. */
export async function requireAdminMode(): Promise<void> {
  if ((await getRequestMode()) !== "admin") notFound();
}
