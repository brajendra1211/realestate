// Run: npx tsx scripts/check-bottom-tabs.ts
import assert from "node:assert/strict";
import { activeTab, tabsFor } from "../src/lib/bottomTabs";

for (const role of [null, "BUYER", "OWNER", "SUBADMIN", "INVESTOR", "AGENT", "ADMIN"]) {
  const tabs = tabsFor(role);
  assert.equal(tabs.length, 5, `${role}: five tabs`);
  assert.equal(tabs[0].label, "Home", `${role}: Home is always first`);
  assert.equal(tabs[4].label, "Profile", `${role}: Profile is always last`);
  assert.deepEqual(tabs.map((t) => !!t.raised), [false, false, true, false, false], `${role}: the round button is in the middle`);
  tabs.forEach((t, i) => assert.equal(activeTab(t.href, role), i, `${role}: ${t.href} lights its own tab`));
}
assert.equal(activeTab("/list-property/request/abc", "OWNER"), 2);
assert.equal(activeTab("/listings/some-home", null), 1, "/listings is not under /list");
assert.equal(activeTab("/dashboard/profile", "OWNER"), 4);
assert.equal(activeTab("/agent/investors/new", "AGENT"), 4);
console.log("bottom tabs: ok");
