import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function clean(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

export async function GET() {
  try {
    const records = await prisma.guaranteeExtension.findMany({
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        formNumber: true,
        guaranteeNumber: true,
        company: true,
        data: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return NextResponse.json({ success: true, records });
  } catch (error) {
    console.error("Guarantee extension list failed:", error);
    return NextResponse.json({ success: false, error: "دریافت سوابق تمدید ضمانت‌نامه ناموفق بود." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { id?: number; values?: Record<string, unknown> };
    if (!body.values || typeof body.values !== "object" || Array.isArray(body.values)) {
      return NextResponse.json({ success: false, error: "اطلاعات فرم معتبر نیست." }, { status: 400 });
    }
    const values = Object.fromEntries(
      Object.entries(body.values).map(([key, value]) => [key, clean(value)]),
    );
    const recordData = {
      formNumber: clean(values.formNumber) || null,
      guaranteeNumber: clean(values.guaranteeNumber) || null,
      company: clean(values.company) || null,
      data: values as Prisma.InputJsonValue,
    };
    const record = body.id
      ? await prisma.guaranteeExtension.update({ where: { id: body.id }, data: recordData })
      : await prisma.guaranteeExtension.create({ data: recordData });
    return NextResponse.json({ success: true, record }, { status: body.id ? 200 : 201 });
  } catch (error) {
    console.error("Guarantee extension save failed:", error);
    return NextResponse.json({ success: false, error: "ذخیره اطلاعات تمدید ضمانت‌نامه ناموفق بود." }, { status: 500 });
  }
}
