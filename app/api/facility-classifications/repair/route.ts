import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SPECIAL_FACILITY_CLASSIFICATION, SPECIAL_FACILITY_NUMBER_FRAGMENT } from "@/lib/facility-classification";

export async function POST() {
  try {
    const reference = await prisma.facilityClassification.findUnique({
      where: { classification: SPECIAL_FACILITY_CLASSIFICATION },
      select: { classification: true },
    });
    if (!reference) {
      return NextResponse.json(
        { success: false, error: "طبقه ۲۰ در جدول FacilityClassification ثبت نشده است." },
        { status: 409 },
      );
    }

    const records = await prisma.bayeganiRecord.findMany({
      where: {
        OR: [
          { facilityNumber: { contains: SPECIAL_FACILITY_NUMBER_FRAGMENT } },
          { facilityNumber: { contains: "۱۵۳۸.۳۴۰" } },
          { facilityNumber: { contains: "١٥٣٨.٣٤٠" } },
        ],
      },
      select: { id: true, rawData: true },
    });
    let updated = 0;
    for (let offset = 0; offset < records.length; offset += 100) {
      const batch = records.slice(offset, offset + 100);
      await prisma.$transaction(batch.map((record) => {
        const rawData = record.rawData && typeof record.rawData === "object" && !Array.isArray(record.rawData)
          ? { ...(record.rawData as Record<string, unknown>) }
          : {};
        rawData["طبقه"] = String(reference.classification);
        if (Object.prototype.hasOwnProperty.call(rawData, "طبقه بایگانی")) {
          rawData["طبقه بایگانی"] = String(reference.classification);
        }
        return prisma.bayeganiRecord.update({
          where: { id: record.id },
          data: { classification: String(reference.classification), rawData: rawData as never },
        });
      }));
      updated += batch.length;
    }

    return NextResponse.json({
      success: true,
      updated,
      classification: reference.classification,
      message: `طبقه ${reference.classification} برای ${updated} قرارداد اصلاح شد.`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "اصلاح طبقه‌بندی ناموفق بود." },
      { status: 500 },
    );
  }
}
