// GET /api/files/:documentId?exp=&sig=: an identity or business document (03 5.10). Only the Compliance Officer and
// the System Administrator can open them, through a link signed for 5 minutes. Every view is audited.
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { q1 } from "@/lib/db";
import { checkSignature } from "@/lib/files";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin", "compliance_officer"], path: "/compliance/applications" });
  if (g.error) return g.error;
  const id = Number((await params).id);
  const u = new URL(req.url);
  if (!checkSignature(id, u.searchParams.get("exp"), u.searchParams.get("sig"))) {
    return NextResponse.json({ error: "This link has expired. Reload the page to open the document again." }, { status: 403 });
  }
  const f = await q1<{ application_id: string | null; vendor_id: string | null; doc_type: string; mime: string; data: Buffer; original_name: string }>(
    `SELECT d.application_id, d.vendor_id, d.doc_type, s.mime, s.data, s.original_name
       FROM documents d JOIN stored_files s ON s.key = d.file_key WHERE d.id = $1`, [id]);
  if (!f) return NextResponse.json({ error: "File not found." }, { status: 404 });
  await audit({ actorId: g.user.userId, action: "DOCUMENT_VIEWED", entity: `${f.application_id ?? f.vendor_id} ${f.doc_type}`, ip: await clientIp() });
  return new NextResponse(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime, "Content-Disposition": `inline; filename="${f.original_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    },
  });
}
