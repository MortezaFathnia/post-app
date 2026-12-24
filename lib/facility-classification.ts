import type { Prisma } from "@prisma/client";

export const SPECIAL_FACILITY_NUMBER_FRAGMENT = "1538.340";
export const SPECIAL_FACILITY_CLASSIFICATION = 20;

export type FacilityClassificationRule = {
  classification: number;
  facilityType: string | null;
  duration: string | null;
};

export function normalizeClassificationDigits(value: unknown): string {
  return String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

export function normalizeClassificationText(value: unknown): string {
  return normalizeClassificationDigits(value)
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim()
    .replace(/^\d+\s*[-–]\s*/, "")
    .toLocaleLowerCase();
}

export function requiresSpecialFacilityClassification(facilityNumber: string | null | undefined): boolean {
  if (!facilityNumber) return false;
  return normalizeClassificationDigits(facilityNumber).includes(SPECIAL_FACILITY_NUMBER_FRAGMENT);
}

function durationMatches(ruleDuration: string | null, suppliedDuration: unknown): boolean {
  const durationText = normalizeClassificationDigits(suppliedDuration).trim();
  const monthsText = durationText.replace(/[^0-9.]/g, "");
  const months = Number(monthsText);
  if (!monthsText || !Number.isFinite(months)) return false;

  const range = normalizeClassificationDigits(ruleDuration).trim().replace(/\s/g, "");
  if (!range) return false;
  const between = range.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/);
  if (between) return months >= Number(between[1]) && months <= Number(between[2]);
  const greaterThan = range.match(/^>\s*(\d+(?:\.\d+)?)$/);
  if (greaterThan) return months > Number(greaterThan[1]);
  const atLeast = range.match(/^>=\s*(\d+(?:\.\d+)?)$/);
  if (atLeast) return months >= Number(atLeast[1]);
  return /^\d+(?:\.\d+)?$/.test(range) && months === Number(range);
}

/** Resolve a class from the configured FacilityClassification table rules. */
export function resolveClassificationFromRules(
  rules: FacilityClassificationRule[],
  facilityType: unknown,
  duration: unknown,
  fallback: string | null = null,
): string | null {
  const normalizedType = normalizeClassificationText(facilityType);
  const typedRules = normalizedType
    ? rules.filter((rule) => normalizeClassificationText(rule.facilityType) === normalizedType)
    : [];

  // When a facility type has duration-specific rows, choose the row matching
  // both fields. If there is only one row for that type, its class is type-based.
  if (typedRules.length > 0) {
    const durationRule = typedRules.find((rule) => durationMatches(rule.duration, duration));
    if (durationRule) return String(durationRule.classification);
    if (typedRules.length === 1) return String(typedRules[0].classification);
  }

  // Some table rows define a duration band without a facility type.
  const durationRule = rules.find((rule) =>
    !normalizeClassificationText(rule.facilityType) && durationMatches(rule.duration, duration)
  );
  return durationRule ? String(durationRule.classification) : fallback;
}

export async function resolveFacilityClassification(
  db: Pick<Prisma.TransactionClient, "facilityClassification">,
  facilityNumber: string,
  fallback: string | null,
  facilityType?: unknown,
  duration?: unknown,
): Promise<string | null> {
  if (requiresSpecialFacilityClassification(facilityNumber)) {
    const special = await db.facilityClassification.findUnique({
      where: { classification: SPECIAL_FACILITY_CLASSIFICATION },
      select: { classification: true },
    });
    if (!special) throw new Error("طبقه ۲۰ در جدول FacilityClassification ثبت نشده است.");
    return String(special.classification);
  }

  const rules = await db.facilityClassification.findMany({
    orderBy: { classification: "asc" },
    select: { classification: true, facilityType: true, duration: true },
  });
  return resolveClassificationFromRules(rules, facilityType, duration, fallback);
}
