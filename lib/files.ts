// Private file storage for uploads (03 5.1 step 3, 5.6 step 9, 5.10). Server only.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { fileProblem } from "./apply-rules";

export const maxUploadMb = () => Number(process.env.MAX_UPLOAD_MB || 5);

/** Real file type from the first bytes; the name and the browser's type are not trusted. */
export function sniff(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  return null;
}

export type Stored = { key: string; name: string; size: number; mime: string };

/** Checks and stores one upload. Returns the error message shown under the document, or the stored file. */
export async function storeUpload(file: File, uploadedBy: number | null, c?: PoolClient): Promise<{ error: string } | Stored> {
  const name = (file.name || "file").replace(/[^\w.\- ]/g, "_").slice(0, 120);
  const pre = fileProblem(name, file.size, maxUploadMb());
  if (pre) return { error: pre };
  const buf = Buffer.from(await file.arrayBuffer());
  const t = sniff(buf);
  if (!t) return { error: `${name} is not allowed. Upload a PDF, PNG or JPEG.` };
  // Renamed on storage (03 5.1 step 3): a random key, never the uploaded name.
  const key = `f/${randomBytes(12).toString("hex")}.${t.ext}`;
  await (c ?? pool).query(
    "INSERT INTO stored_files (key, original_name, mime, size_bytes, data, uploaded_by) VALUES ($1, $2, $3, $4, $5, $6)",
    [key, name, t.mime, buf.length, buf, uploadedBy],
  );
  return { key, name, size: buf.length, mime: t.mime };
}

const secret = () => process.env.SESSION_SECRET || "dev-secret";

/** Signed link to a stored file, valid for 5 minutes (screen AJ "Signed link · expires in 5 minutes"). */
// `kind` keeps a document link from opening a permit with the same number, and the other way round.
export type FileKind = "doc" | "permit" | "proof" | "violation" | "dispute";
const ROUTE: Record<FileKind, string> = { doc: "/api/files", permit: "/api/permit-files", proof: "/api/proof-files", violation: "/api/violation-files", dispute: "/api/violation-files" };
const payload = (kind: FileKind, id: number, exp: number | string) => (kind === "doc" ? `${id}.${exp}` : `${kind}:${id}.${exp}`);

export function signedFileUrl(docId: number, now = Date.now(), kind: FileKind = "doc") {
  const exp = Math.floor(now / 1000) + 300;
  const sig = createHmac("sha256", secret()).update(payload(kind, docId, exp)).digest("hex").slice(0, 32);
  return `${ROUTE[kind]}/${docId}?${kind === "violation" || kind === "dispute" ? `k=${kind === "dispute" ? "dispute" : "photo"}&` : ""}exp=${exp}&sig=${sig}`;
}

export function checkSignature(docId: number, exp: string | null, sig: string | null, kind: FileKind = "doc") {
  if (!exp || !sig || Number(exp) * 1000 < Date.now()) return false;
  const want = createHmac("sha256", secret()).update(payload(kind, docId, exp)).digest("hex").slice(0, 32);
  return want.length === sig.length && timingSafeEqual(Buffer.from(want), Buffer.from(sig));
}
