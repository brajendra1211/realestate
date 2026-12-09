import { readFile } from "node:fs/promises";
import { uploadedFilePath } from "@/lib/upload";

// Photos are saved to public/uploads while the site is running, and the production server only serves the files
// that were in public/ when it started: a photo uploaded today can answer 404 until the next restart. Files that are
// already known are still served by Next itself; this route answers for the new ones.
const TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const type = TYPES[file.split(".").pop()?.toLowerCase() ?? ""];
  // Plain file names only (uploads are UUIDs): no folders, no "..".
  if (!type || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/.test(file)) return new Response("Not found", { status: 404 });
  try {
    const bytes = await readFile(uploadedFilePath(file));
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
