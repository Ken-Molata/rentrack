// GET /api/violation-files/:id?k=photo|dispute&exp=&sig=: a violation photo (10.2) or a dispute proof (10.8).
// Staff who review violations only, through a link signed for 5 minutes. Every view is audited.
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { q1 } from "@/lib/db";
import { checkSignature } from "@/lib/files";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin", "property_manager", "compliance_officer"], path: "/admin/violations" });
  if (g.error) return g.error;
  const id = Number((await params).id);
  const u = new URL(req.url);
  const kind = u.searchParams.get("k") === "dispute" ? "dispute" : "violation";
  if (!checkSignature(id, u.searchParams.get("exp"), u.searchParams.get("sig"), kind)) {
    return NextResponse.json({ error: "This link has expired. Reload the page to open the document again." }, { status: 403 });
  }
  const f = await q1<{ mime: string; data: Buffer; original_name: string }>(kind === "dispute"
    ? "SELECT s.mime, s.data, s.original_name FROM disputes d JOIN stored_files s ON s.key = d.file_key WHERE d.id = $1"
    : "SELECT s.mime, s.data, s.original_name FROM violations v JOIN stored_files s ON s.key = v.file_key WHERE v.id = $1", [id]);
  if (!f) return NextResponse.json({ error: "File not found." }, { status: 404 });
  await audit({ actorId: g.user.userId, action: "VIOLATION_FILE_VIEWED", entity: `${kind} ${id}`, ip: await clientIp() });
  return new NextResponse(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime, "Content-Disposition": `inline; filename="${f.original_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    },
  });
}
