"use client";

import { usePathname } from "next/navigation";

const address = "contact@rayvision.fun";

export function ContactEmail({ zh }: { zh: boolean }) {
  return (
    <span>
      {zh ? "联系邮箱" : "Email us"}{" "}
      <a href={`mailto:${address}`} className="break-words font-medium underline underline-offset-2 hover:text-blue-700">
        {address}
      </a>
    </span>
  );
}

export function ContactFooter() {
  const path = usePathname();
  if (path.startsWith("/admin/")) return null;
  return (
    <div className="border-t border-slate-200 bg-white px-4 py-5 text-center text-sm leading-6 text-slate-600">
      <ContactEmail zh={path === "/zh" || path.startsWith("/zh/")} />
    </div>
  );
}
