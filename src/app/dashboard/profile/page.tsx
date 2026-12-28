import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SingleImageField } from "@/components/SingleImageField";
import { updateProfile } from "./actions";
import { SmartInput } from "@/components/forms/FormKit";
import { PlaceInput } from "@/components/forms/PlaceInput";

type SearchParams = Promise<{ saved?: string; error?: string }>;

export default async function ProfilePage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session) redirect("/login");

  const { saved, error } = await searchParams;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { identity: true },
  });
  if (!user) redirect("/login");

  const isOwner = session.user.role === "OWNER";
  const isLister = isOwner;
  const publicPath = "owners";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">My profile</h1>
      {isLister && (
        <p className="mt-1 text-sm text-slate-500">
          This information appears on your public profile page for search visibility.
          {user.slug && (
            <>
              {" "}
              <Link href={`/${publicPath}/${user.slug}`} className="text-blue-600 hover:underline">
                View public profile
              </Link>
            </>
          )}
        </p>
      )}

      {isLister && (
        <p
          className={`mt-4 max-w-2xl rounded-lg px-3 py-2 text-sm ${
            user.verified ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"
          }`}
        >
          {user.verified
            ? "Your profile is verified — it's live on the public site."
            : "Your profile is pending admin verification. It (and your listings) won't be publicly visible until verified."}
        </p>
      )}

      {error === "invalidPhone" && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
          Enter a valid 10-digit mobile number (starting with 6, 7, 8 or 9).
        </div>
      )}
      {saved === "1" && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">Saved.</p>
      )}

      <form action={updateProfile} className="mt-6 space-y-4">
        <div>
          <label className="text-sm font-medium text-slate-700">Full name</label>
          <input
            type="text"
            name="name"
            required
            defaultValue={user.name}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-slate-700">Phone</label>
          <SmartInput kind="mobile"
            name="phone"
            defaultValue={user.phone ?? undefined}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        {isLister && (
          <>
            <div>
              <label className="text-sm font-medium text-slate-700">About</label>
              <textarea
                name="about"
                rows={4}
                placeholder="Tell buyers and tenants a bit about yourself or your agency."
                defaultValue={user.identity?.about ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <SingleImageField
              name="logoUrl"
              label="Profile photo"
              defaultValue={user.identity?.logoUrl}
            />
            <div>
              <label className="text-sm font-medium text-slate-700">
                Address / area you serve
              </label>
              <PlaceInput
                name="address"
                whole
                defaultValue={user.identity?.address ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Website</label>
              <input
                type="url"
                name="website"
                placeholder="https://"
                defaultValue={user.identity?.website ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Instagram</label>
              <input
                type="url"
                name="instagramUrl"
                placeholder="https://instagram.com/…"
                defaultValue={user.identity?.instagramUrl ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Facebook</label>
              <input
                type="url"
                name="facebookUrl"
                placeholder="https://facebook.com/…"
                defaultValue={user.identity?.facebookUrl ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Secondary / Alternate Mobile</label>
            <SmartInput kind="mobile"
              name="secondaryPhone"
              placeholder="Any second contact number"
              defaultValue={user.identity?.secondaryPhone ?? undefined}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">WhatsApp Mobile Number</label>
            <SmartInput kind="mobile"
              name="whatsappNumber"
              placeholder="WhatsApp number"
              defaultValue={user.identity?.whatsappNumber ?? undefined}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Date of Birth</label>
            <input
              type="date"
              name="dateOfBirth"
              defaultValue={user.identity?.dateOfBirth ? user.identity.dateOfBirth.toISOString().split("T")[0] : undefined}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Age</label>
            <input
              type="number"
              name="age"
              min={18}
              max={100}
              placeholder="Years"
              defaultValue={user.identity?.age ?? undefined}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Customer Proof & KYC Verification */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Customer Proof & Identity Verification</h2>
            <p className="text-xs text-slate-500">Aadhaar card front & back and PAN card details.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700">Aadhaar Card Number</label>
              <input
                type="text"
                name="aadhaarNumber"
                placeholder="12-digit Aadhaar number"
                maxLength={12}
                defaultValue={user.identity?.aadhaarNumber ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">PAN Card Number</label>
              <input
                type="text"
                name="panNumber"
                placeholder="ABCDE1234F"
                maxLength={10}
                defaultValue={user.identity?.panNumber ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono uppercase focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <SingleImageField
                name="aadhaarFrontUrl"
                label="Aadhaar Card Front"
                defaultValue={user.identity?.aadhaarFrontUrl}
              />
            </div>
            <div>
              <SingleImageField
                name="aadhaarBackUrl"
                label="Aadhaar Card Back"
                defaultValue={user.identity?.aadhaarBackUrl}
              />
            </div>
            <div className="sm:col-span-2">
              <SingleImageField
                name="panCardUrl"
                label="PAN Card Photo"
                defaultValue={user.identity?.panCardUrl}
              />
            </div>
          </div>
        </div>

        {/* Banking Details with Cancelled Cheque */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Banking Details & Cancelled Cheque</h2>
            <p className="text-xs text-slate-500">Official bank details for transactions, refunds, and earnings.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700">Bank Account Holder Name</label>
              <input
                type="text"
                name="bankAccountName"
                defaultValue={user.identity?.bankAccountName ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Bank Account Number</label>
              <input
                type="text"
                name="bankAccountNumber"
                defaultValue={user.identity?.bankAccountNumber ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Bank IFSC Code</label>
              <input
                type="text"
                name="bankIfsc"
                defaultValue={user.identity?.bankIfsc ?? undefined}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono uppercase focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Bank Name & Branch</label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <input
                  type="text"
                  name="bankName"
                  placeholder="Bank"
                  defaultValue={user.identity?.bankName ?? undefined}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="text"
                  name="bankBranch"
                  placeholder="Branch"
                  defaultValue={user.identity?.bankBranch ?? undefined}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <SingleImageField
                name="cancelledChequeUrl"
                label="Cancelled Cheque Photo / Passbook Front"
                defaultValue={user.identity?.cancelledChequeUrl}
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Save profile
        </button>
      </form>
    </div>
  );
}
