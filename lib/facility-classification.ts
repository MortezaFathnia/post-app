import type { Prisma } from "@prisma/client";

export const SPECIAL_FACILITY_NUMBER_FRAGMENT = "1538.340";
export const SPECIAL_FACILITY_CLASSIFICATION = 20;

export function requiresSpecialFacilityClassification(facilityNumber: string | null | undefined): boolean {
  if (!facilityNumber) return false;
  const normalized = facilityNumber
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  return normalized.includes(SPECIAL_FACILITY_NUMBER_FRAGMENT);
}

export async function resolveFacilityClassification(
  db: Pick<Prisma.TransactionClient, "facilityClassification">,
  facilityNumber: string,
  fallback: string | null,
): Promise<string | null> {
  if (!requiresSpecialFacilityClassification(facilityNumber)) return fallback;

  const reference = await db.facilityClassification.findUnique({
    where: { classification: SPECIAL_FACILITY_CLASSIFICATION },
    select: { classification: true },
  });
  if (!reference) {
    throw new Error("طبقه ۲۰ در جدول FacilityClassification ثبت نشده است.");
  }
  return String(reference.classification);
}
