"use client";

import type { ReactNode } from "react";

/** A form whose submit first asks "are you sure?" (used for deletes in the admin list). */
export function ConfirmForm({
  action,
  message,
  children,
  className,
}: {
  action: (formData: FormData) => void | Promise<void>;
  message: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </form>
  );
}

/** A form whose submit first asks for the reason, sent as "reason". Without one nothing happens. */
export function ReasonForm({
  action,
  message,
  children,
  className,
}: {
  action: (formData: FormData) => void | Promise<void>;
  message: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(e) => {
        const reason = window.prompt(message)?.trim();
        if (!reason) return e.preventDefault();
        (e.currentTarget.elements.namedItem("reason") as HTMLInputElement).value = reason;
      }}
    >
      <input type="hidden" name="reason" />
      {children}
    </form>
  );
}
