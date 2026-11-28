import Link from "next/link";
import { SITE_NAME } from "@/lib/config";

export function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2 whitespace-nowrap font-medium text-text"
    >
      <span aria-hidden="true" className="h-3 w-3 rounded-full bg-accent" />
      {SITE_NAME}
    </Link>
  );
}
