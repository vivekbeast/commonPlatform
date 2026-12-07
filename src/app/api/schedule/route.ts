import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createScheduled, listScheduled, processDue, updateScheduled } from "@/lib/scheduler";

const createSchema = z.object({
  items: z
    .array(
      z.object({
        founderId: z.string().min(1),
        subject: z.string().min(2).max(200),
        body: z.string().min(10).max(5000),
        sendAt: z.string().datetime(),
      })
    )
    .min(1)
    .max(100),
});

const patchSchema = z.object({
  id: z.string().min(1),
  sendAt: z.string().datetime().optional(),
  status: z.enum(["cancelled", "scheduled"]).optional(),
});

/** Lists this user's schedule, sending anything that has come due since last time. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const sentNow = await processDue(auth.user.id);
  return NextResponse.json({ items: await listScheduled(auth.user.id), sentNow });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid schedule." }, { status: 400 });
  }
  const earliest = Date.now() - 60_000;
  if (parsed.data.items.some((i) => Date.parse(i.sendAt) < earliest)) {
    return NextResponse.json({ error: "That time has already passed." }, { status: 400 });
  }
  return NextResponse.json({ items: await createScheduled(auth.user.id, parsed.data.items) }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid change." }, { status: 400 });
  const ok = await updateScheduled(auth.user.id, parsed.data.id, parsed.data);
  if (!ok) return NextResponse.json({ error: "Not found or already sent." }, { status: 404 });
  return NextResponse.json({ items: await listScheduled(auth.user.id) });
}
