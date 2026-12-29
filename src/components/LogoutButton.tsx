"use client";

import { signOut } from "next-auth/react";

export function LogoutButton({ className, children = "Sign out" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => signOut({ callbackUrl: "/" })}
    >
      {children}
    </button>
  );
}


