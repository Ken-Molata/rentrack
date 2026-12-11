// GET /api/proof-files/:proofId?exp=&sig=: a receipt sent as proof of payment (03 4.9 step 4). Only Finance
// and the System Administrator, through a link signed for 5 minutes (the vendor
// already holds the receipt). Every view is audited.
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { q1 } from "@/lib/db";
import { checkSignature } from "@/lib/files";
import { requireApi } from "@/lib/guard";
import { clientIp } from "@/lib/session";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApi(req, { roles: ["system_admin", "finance_officer"], path: "/finance/proofs" });
  if (g.error) return g.error;
  const id = Number((await params).id);
  const u = new URL(req.url);
  if (!checkSignature(id, u.searchParams.get("exp"), u.searchParams.get("sig"), "proof")) {
    return NextResponse.json({ error: "This link has expired. Reload the page to open the document again." }, { status: 403 });
  }
  const f = await q1<{ vendor_id: string; mime: string; data: Buffer; original_name: string }>(
    "SELECT p.vendor_id, s.mime, s.data, s.original_name FROM payment_proofs p JOIN stored_files s ON s.key = p.file_key WHERE p.id = $1", [id]);
  if (!f) return NextResponse.json({ error: "File not found." }, { status: 404 });
  await audit({ actorId: g.user.userId, action: "PROOF_FILE_VIEWED", entity: `proof ${id}`, ip: await clientIp(), after: { vendor: f.vendor_id } });
  return new NextResponse(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": `${u.searchParams.get("download") ? "attachment" : "inline"}; filename="${f.original_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    },
  });
}
