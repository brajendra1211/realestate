import { redirect } from "next/navigation";

// A partner's listing is always the paid one.
export default function NewListingPage() {
  redirect("/agent/self-listing/new");
}
