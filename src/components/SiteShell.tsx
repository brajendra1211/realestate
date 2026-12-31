"use client";

import { usePathname } from "next/navigation";

export function SiteShell({
  children,
  navbar,
  footer,
  whatsapp,
  chatbot,
  bottomBar,
}: {
  children: React.ReactNode;
  navbar: React.ReactNode;
  footer: React.ReactNode;
  whatsapp: React.ReactNode;
  chatbot: React.ReactNode;
  bottomBar: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  // The admin console brings its own header.
  const isAdmin = /^\/admin(\/|$)/.test(pathname);
  // Signed-in work portals drop the marketing footer and floating site widgets, so they feel like an app, not a web page.
  const isPortal = isAdmin || /^\/(agent|dashboard|investor|account|activity)(\/|$)/.test(pathname);

  // A brochure link sent to a customer shows the brochure and nothing else.
  if (/^\/brochure\//.test(pathname)) return <main className="flex-1">{children}</main>;

  return (
    <>
      {!isAdmin && navbar}
      <main className="flex-1">{children}</main>
      {!isPortal && (
        <>
          {/* On phones only the home page carries the long footer; the Profile tab holds the same links. */}
          <div className={pathname === "/" ? "" : "max-md:hidden"}>{footer}</div>
          {whatsapp}
          {chatbot}
        </>
      )}
      {bottomBar}
    </>
  );
}
