"use client";

import { useState } from "react";
import { SmartInput } from "@/components/forms/FormKit";
import { btnDanger, btnPrimary, inputCls } from "@/components/admin/ui";
import { createUserAction, deleteUserAction, updateUserAction } from "./actions";
import { PlaceInput } from "@/components/forms/PlaceInput";

type U = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  identity: {
    secondaryPhone: string | null;
    whatsappNumber: string | null;
    company: string | null;
    address: string | null;
  } | null;
};

const lab = "mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400";

/** Edit + delete for one account (admin only). */
export function EditUserCard({ user, isSelf }: { user: U; isSelf: boolean }) {
  const phone = (v: string | null) => (v ?? "").replace(/\D/g, "").slice(-10);
  return (
    <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
      <h2 className="text-lg font-bold text-ink">Edit account</h2>
      <form action={updateUserAction} className="grid gap-3 md:grid-cols-2">
        <input type="hidden" name="id" value={user.id} />
        <label>
          <span className={lab}>Name</span>
          <SmartInput kind="letters" name="name" required defaultValue={user.name} />
        </label>
        <label>
          <span className={lab}>Email</span>
          <input type="email" name="email" defaultValue={user.email ?? ""} className={inputCls} />
        </label>
        <label>
          <span className={lab}>Mobile</span>
          <SmartInput kind="mobile" name="phone" defaultValue={phone(user.phone)} placeholder="10-digit mobile" />
        </label>
        <label>
          <span className={lab}>Secondary mobile</span>
          <SmartInput kind="mobile" name="secondaryPhone" defaultValue={phone(user.identity?.secondaryPhone ?? null)} placeholder="Optional" />
        </label>
        <label>
          <span className={lab}>WhatsApp number</span>
          <SmartInput kind="mobile" name="whatsappNumber" defaultValue={phone(user.identity?.whatsappNumber ?? null)} placeholder="Optional" />
        </label>
        <label>
          <span className={lab}>Company</span>
          <input name="company" defaultValue={user.identity?.company ?? ""} className={inputCls} />
        </label>
        <label className="md:col-span-2">
          <span className={lab}>Address</span>
          <PlaceInput name="address" whole defaultValue={user.identity?.address ?? ""} className={inputCls} />
        </label>
        <div className="md:col-span-2">
          <button type="submit" className={btnPrimary}>
            Save changes
          </button>
        </div>
      </form>

      {user.role !== "ADMIN" && !isSelf && (
        <form action={deleteUserAction} className="border-t border-slate-100 pt-4">
          <input type="hidden" name="id" value={user.id} />
          <p className="mb-2 text-sm text-slate-500">
            Deleting removes this person and their own data (wallet, deals, documents, saved items). Properties stay and move to your account.
            This cannot be undone.
          </p>
          <label className="mb-3 flex items-center gap-2 text-sm font-semibold text-red-700">
            <input type="checkbox" name="confirm" required className="h-4 w-4 accent-red-600" /> I understand, delete {user.name}
          </label>
          <button type="submit" className={btnDanger}>
            Delete user
          </button>
        </form>
      )}
    </div>
  );
}

export type AgentOption = { id: string; label: string };

/** Create any account from the people list — no OTP: the admin vouches for the person. */
export function CreateUserCard({ agents }: { agents: AgentOption[] }) {
  const [role, setRole] = useState("BUYER");
  const needsPassword = role === "OWNER" || role === "AGENT";
  return (
    <details className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
      <summary className="cursor-pointer text-sm font-bold text-ink">+ Register a person (no OTP needed)</summary>
      <form action={createUserAction} className="mt-4 grid gap-3 md:grid-cols-2">
        <label>
          <span className={lab}>Role</span>
          <select name="role" className={inputCls} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="BUYER">Buyer</option>
            <option value="OWNER">Owner</option>
            <option value="AGENT">Channel partner (agent)</option>
            <option value="INVESTOR">Referral partner (investor)</option>
          </select>
        </label>
        <label>
          <span className={lab}>Name</span>
          <SmartInput kind="letters" name="name" required />
        </label>
        <label>
          <span className={lab}>Mobile</span>
          <SmartInput kind="mobile" name="phone" required placeholder="10-digit mobile" />
        </label>
        <label>
          <span className={lab}>Email{needsPassword ? " (required)" : " (optional)"}</span>
          <input type="email" name="email" required={needsPassword} className={inputCls} />
        </label>
        {needsPassword && (
          <label>
            <span className={lab}>Password (min 8 characters)</span>
            <input type="text" name="password" required minLength={8} className={inputCls} autoComplete="off" />
          </label>
        )}
        {role === "AGENT" && (
          <>
            <label>
              <span className={lab}>City</span>
              <input name="city" required className={inputCls} placeholder="e.g. Noida" />
            </label>
            <label>
              <span className={lab}>Shop / office name</span>
              <input name="shopName" className={inputCls} placeholder="Optional" />
            </label>
          </>
        )}
        {role === "INVESTOR" && (
          <label className="md:col-span-2">
            <span className={lab}>Belongs to channel partner</span>
            <select name="referringAgentId" required className={inputCls} defaultValue="">
              <option value="" disabled>
                Choose a channel partner…
              </option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="text-xs text-slate-400 md:col-span-2">
          {role === "BUYER" && "The buyer logs in with an OTP on this mobile number."}
          {role === "OWNER" && "The owner logs in with this email and password."}
          {role === "AGENT" && "Created already verified. Issue the partner code and plan from Plans / Partners. KYC documents can be added later."}
          {role === "INVESTOR" && "The referral partner logs in with an OTP on this mobile number. Their registration fee starts as pending."}
        </p>
        <div className="md:col-span-2">
          <button type="submit" className={btnPrimary}>
            Create {role === "AGENT" ? "channel partner" : role === "INVESTOR" ? "referral partner" : role.toLowerCase()}
          </button>
        </div>
      </form>
    </details>
  );
}
