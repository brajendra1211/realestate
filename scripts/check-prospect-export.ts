// Run: npx tsx scripts/check-prospect-export.ts [file.xlsx to write]
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { prospectWhere, readProspectFilters } from "../src/lib/prospectFilter";
import { xlsxFile } from "../src/lib/xlsx";

const where = (p: Record<string, string>) => prospectWhere(readProspectFilters(p));
assert.deepEqual(where({}), {}, "no filter: everybody");
assert.deepEqual(where({ from: "31-12-2026", kind: "x", s: "x" }), {}, "wrong values are ignored");
assert.deepEqual(where({ from: "2026-12-30", to: "2026-12-30" }), { createdAt: { gte: new Date("2026-12-29T18:30:00Z"), lt: new Date("2026-12-30T18:30:00Z") } }, "one whole day in India");
assert.deepEqual(where({ s: "NEW", kind: "SALE" }), { kind: "SALE", status: "ACTIVE", contactedAt: null });

const file = xlsxFile("Leads", [["Name", 20], ["Mobile", 14]], [["=1+1 <A & \"B\">\u0001", "9876543210"], ["रवि", ""]]);
const size = file.readUInt32LE(18), name = file.readUInt16LE(26);
assert.equal(file.readUInt32LE(14), crc32(file.subarray(30 + name, 30 + name + size)), "checksum of the first file");
assert.ok(file.includes("=1+1 &lt;A &amp; &quot;B&quot;&gt;</t>"), "text is escaped, control characters are gone");
if (process.argv[2]) writeFileSync(process.argv[2], file);
console.log("ok");
process.exit(0);
