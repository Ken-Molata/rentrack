// GET /api/permit-files/:permitId?exp=&sig=: the uploaded permit file (03 5.1 step 8.3, 5.2 step 3). Only Compliance
// and the System Administrator, through a link signed for 5 minutes ("only you and Compliance can view it" on screen H
// covers the vendor's own upload, which they already hold). Every view is audited.
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { q1 } from "@/lib/db";
import { checkSignature } from "@/lib/files";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin", "compliance_officer"], path: "/admin/compliance" });
  if (g.error) return g.error;
  const id = Number((await params).id);
  const u = new URL(req.url);
  if (!checkSignature(id, u.searchParams.get("exp"), u.searchParams.get("sig"), "permit")) {
    return NextResponse.json({ error: "This link has expired. Reload the page to open the document again." }, { status: 403 });
  }
  const f = await q1<{ vendor_id: string; mime: string; data: Buffer; original_name: string }>(
    "SELECT p.vendor_id, s.mime, s.data, s.original_name FROM permits p JOIN stored_files s ON s.key = p.file_key WHERE p.id = $1", [id]);
  if (!f) return NextResponse.json({ error: "File not found." }, { status: 404 });
  await audit({ actorId: g.user.userId, action: "PERMIT_FILE_VIEWED", entity: `permit ${id}`, ip: await clientIp(), after: { vendor: f.vendor_id } });
  return new NextResponse(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": `${u.searchParams.get("download") ? "attachment" : "inline"}; filename="${f.original_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    },
  });
}
