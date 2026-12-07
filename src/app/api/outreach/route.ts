import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  deleteOutreachRecord,
  getDatabaseMeta,
  insertOutreachRecord,
  listOutreachRecords,
  updateOutreachRecord,
} from "@/lib/db";
import { checkRateLimit } from "@/lib/security";
import { outreachPatchSchema, outreachRecordSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;
    const userId = auth.user.id;
    const [records, meta] = await Promise.all([
      listOutreachRecords(userId),
      getDatabaseMeta(),
    ]);
    return NextResponse.json({ records, meta });
  } catch (err) {
    console.error("Failed to load outreach records:", err);
    return NextResponse.json({ error: "Failed to read outreach records." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;
    const userId = auth.user.id;
    if (!(await checkRateLimit(`outreach:${userId}`, 60, 60_000)).allowed) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }
    const parsed = outreachRecordSchema.safeParse(((await req.json().catch(() => ({}))) as { record?: unknown }).record);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid outreach record payload." }, { status: 400 });
    }
    const record = parsed.data;
    const saved = await insertOutreachRecord(record, userId);
    const meta = await getDatabaseMeta();
    return NextResponse.json({ record: saved, meta }, { status: 201 });
  } catch (err) {
    console.error("Failed to insert outreach record:", err);
    return NextResponse.json({ error: "Failed to persist outreach record." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;
    const userId = auth.user.id;
    if (!(await checkRateLimit(`outreach:${userId}`, 60, 60_000)).allowed) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }
    const parsed = outreachPatchSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update." }, { status: 400 });
    }
    const { id, patch } = parsed.data;
    const updated = await updateOutreachRecord(id, patch, userId);
    if (!updated) {
      return NextResponse.json({ error: "Outreach record not found." }, { status: 404 });
    }
    const meta = await getDatabaseMeta();
    return NextResponse.json({ record: updated, meta });
  } catch (err) {
    console.error("Failed to update outreach record:", err);
    return NextResponse.json({ error: "Failed to update outreach record." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;
    const userId = auth.user.id;
    const id = (req.nextUrl.searchParams.get("id") || "").slice(0, 80);
    if (!id) {
      return NextResponse.json({ error: "Missing record id." }, { status: 400 });
    }
    await deleteOutreachRecord(id, userId);
    const meta = await getDatabaseMeta();
    return NextResponse.json({ ok: true, meta });
  } catch (err) {
    console.error("Failed to delete outreach record:", err);
    return NextResponse.json({ error: "Failed to delete outreach record." }, { status: 500 });
  }
}
