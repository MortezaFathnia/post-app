import { NextRequest, NextResponse } from "next/server";
import { ContractType, LoanType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { mapDbExcelRow } from "@/lib/excel/mappping";

export const runtime = "nodejs";

function clean(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

function splitName(value: string) {
  const parts = value.trim().split(/\\s+/).filter(Boolean);
  return { name: parts.shift() ?? "", lastName: parts.join(" ") };
}

function digits(value: string) {
  return value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^0-9]/g, "");
}

function highestSerial(records: Array<{ serial: string | null; serialSort: bigint | null }>) {
  let highest = 0n;
  for (const record of records) {
    if (record.serialSort && record.serialSort > highest) highest = record.serialSort;
    const value = digits(record.serial ?? "");
    if (value && value.length <= 18 && BigInt(value) > highest) highest = BigInt(value);
  }
  return highest;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { row?: Record<string, unknown>; enabledGuarantors?: boolean[] };
    if (!body.row || typeof body.row !== "object" || Array.isArray(body.row)) {
      return NextResponse.json({ success: false, error: "اطلاعات فرم معتبر نیست." }, { status: 400 });
    }
    const row = Object.fromEntries(Object.entries(body.row).map(([key, value]) => [key, clean(value)]));
    const data = mapDbExcelRow(row);
    const contractNumber = clean(row["قرارداد(شماره پیگیری بانک مرکزی)"]);
    const contractCode = clean(row["شماره اندیکاتور(برای فرم قرارداد)"]);
    const borrowerNationalCode = digits(clean(row["کدملی/شناسه ملی مدیون"]));
    const borrowerCustomerNumber = clean(row["شماره مشتری مدیون"]);

    if (!contractNumber || !contractCode) {
      return NextResponse.json({ success: false, error: "شماره قرارداد و شماره اندیکاتور الزامی است." }, { status: 400 });
    }
    if (!data.name || !borrowerNationalCode || borrowerNationalCode.length !== 10 || !borrowerCustomerNumber) {
      return NextResponse.json({ success: false, error: "نام متقاضی، کد ملی ۱۰ رقمی و شماره مشتری متقاضی الزامی است." }, { status: 400 });
    }
    if (!data.facilityAmount) {
      return NextResponse.json({ success: false, error: "مبلغ تسهیلات اعطایی الزامی است." }, { status: 400 });
    }

    const enabled = body.enabledGuarantors ?? [true, false, false];
    const guarantorSpecs = [
      { role: "GUARANTOR_1" as const, n: 1, enabled: enabled[0] !== false },
      { role: "GUARANTOR_2" as const, n: 2, enabled: enabled[1] === true },
      { role: "GUARANTOR_3" as const, n: 3, enabled: enabled[2] === true },
    ];
    const guarantors = guarantorSpecs.filter(item => item.enabled).map(item => {
      const n = item.n;
      const fullName = clean(row[`نام و نام خانوادگی ضامن${n}`]);
      const nationalCode = digits(clean(row[`کدملی/شناسه ملی ضامن ${n}`]) || clean(row[`کدملی/شناسه ملی ضامن${n}`]));
      const customerNumber = clean(row[`شماره مشتری ضامن ${n}`]);
      return { ...item, fullName, nationalCode, customerNumber };
    });
    for (const guarantor of guarantors) {
      if (!guarantor.fullName || !guarantor.nationalCode || guarantor.nationalCode.length !== 10 || !guarantor.customerNumber) {
        return NextResponse.json({ success: false, error: `نام، کد ملی ۱۰ رقمی و شماره مشتری ضامن ${guarantor.n} الزامی است.` }, { status: 400 });
      }
      if (guarantor.nationalCode === borrowerNationalCode) {
        return NextResponse.json({ success: false, error: `کد ملی ضامن ${guarantor.n} با متقاضی یکسان است.` }, { status: 400 });
      }
    }

    const result = await prisma.$transaction(async tx => {
      const existingFacility = await tx.contractDetails.findUnique({ where: { facilityNumber: contractNumber }, select: { id: true } });
      if (existingFacility) throw new Error("شماره قرارداد قبلاً ثبت شده است.");

      const saveCustomer = async (person: {
        fullName: string; nationalCode: string; customerNumber: string;
        postalCode?: string | null; birthCertificateNumber?: string | null; birthCertificateSerial?: string | null;
        birthDate?: string | null; fatherName?: string | null; birthPlace?: string | null; residence?: string | null;
        address?: string | null; workAddress?: string | null; landline?: string | null; workPhone?: string | null;
        mobile?: string | null; occupation?: string | null; accountNumber?: string | null; accountOpeningDate?: string | null;
        longTermDepositNumber?: string | null; longTermDepositAmount?: string | null;
      }) => {
        const name = splitName(person.fullName);
        const customerData = {
          name: name.name, lastName: name.lastName || null, nationalCode: person.nationalCode,
          customerNumber: person.customerNumber || null, postalCode: person.postalCode || null,
          birthCertificateNumber: person.birthCertificateNumber || null, birthCertificateSerial: person.birthCertificateSerial || null,
          birthDate: person.birthDate || null, fatherName: person.fatherName || null, birthPlace: person.birthPlace || null,
          residence: person.residence || null, address: person.address || null, workAddress: person.workAddress || null,
          landline: person.landline || null, workPhone: person.workPhone || null, mobile: person.mobile || null,
          occupation: person.occupation || null, accountNumber: person.accountNumber || null,
          accountOpeningDate: person.accountOpeningDate || null, longTermDepositNumber: person.longTermDepositNumber || null,
          longTermDepositAmount: person.longTermDepositAmount || null,
        };
        const byNationalCode = await tx.customer.findUnique({ where: { nationalCode: person.nationalCode } });
        const byCustomerNumber = await tx.customer.findUnique({ where: { customerNumber: person.customerNumber } });
        if (byNationalCode && byCustomerNumber && byNationalCode.id !== byCustomerNumber.id) {
          throw new Error(`کد ملی و شماره مشتری «${person.customerNumber}» به دو مشتری متفاوت تعلق دارند.`);
        }
        const existing = byNationalCode ?? byCustomerNumber;
        return existing
          ? tx.customer.update({ where: { id: existing.id }, data: customerData })
          : tx.customer.create({ data: customerData });
      };

      const borrower = await saveCustomer({
        fullName: clean(row["نام و نام خانوادگی مدیون"]), nationalCode: borrowerNationalCode, customerNumber: borrowerCustomerNumber,
        postalCode: data.postalCode, birthCertificateNumber: data.birthCertificateNumber,
        birthCertificateSerial: data.birthCertificateSerial, birthDate: data.birthDate, fatherName: data.fatherName,
        birthPlace: data.birthPlace, residence: data.residence, address: data.address, workAddress: data.workAddress,
        landline: data.landline, workPhone: data.workPhone, mobile: data.mobile, occupation: data.occupation,
        accountNumber: data.debtorAccountNumber, accountOpeningDate: data.debtorAccountOpeningDate,
        longTermDepositNumber: data.debtorLongTermDepositNumber, longTermDepositAmount: data.debtorLongTermDepositAmount,
      });

      const contractPayload: Prisma.ContractDetailsUncheckedCreateInput = {
        facilityNumber: contractNumber, customerNumber: borrower.customerNumber,
        contractReference: contractCode, contractNumber, creationSource: "MANUAL",
        contractType: clean(row["نوع تسهیلات(انتخاب شود)"]).includes("خرید دین") ? ContractType.DEBT_DISCOUNTING : data.contractType ?? ContractType.MORABAHA, loanType: data.loanType ?? LoanType.INSTALLMENT,
        contractDate: data.contractDate ?? "", requestNumber: data.requestNumber, requestDate: data.requestDate,
        approvalNumber: data.approvalNumber, approvalDate: data.approvalDate, maturityDate: data.maturityDate,
        facilityDescription: data.facilityDescription, economicSector: data.economicSector, useOfFunds: data.useOfFunds,
        transactionDescription: data.transactionDescription, interestRate: data.interestRate,
        latePaymentRate: data.latePaymentRate, prepayment: data.prepayment, payableAmount: data.payableAmount,
        facilityAmount: data.facilityAmount, contractDuration: data.contractDuration, repaymentMethod: data.repaymentMethod,
        gracePeriod: data.gracePeriod, installmentCount: clean(row["تعداد اقساط"]) || null,
        installmentInterval: data.installmentInterval, firstInstallmentDate: data.firstInstallmentDate,
        firstQardInstallmentDate: data.firstQardInstallmentDate, bankParticipationPercent: data.bankParticipationPercent,
        proposedPartnershipProfit: data.proposedPartnershipProfit, proposedMudarabahProfit: data.proposedMudarabahProfit,
        collateralType: data.collateralType, collateralDescription: data.collateralDescription,
        collateralValue: clean(row["مبلغ وثیقه"]) || null,
      };
      const contract = await tx.contractDetails.create({ data: contractPayload });

      await tx.contractCustomer.create({
        data: { facilityNumber: contractNumber, customerNumber: borrower.customerNumber!, role: "BORROWER" },
      });

      for (const guarantor of guarantors) {
        const n = guarantor.n;
        const prefix = `ضامن ${n}`;
        const saved = await saveCustomer({
          fullName: guarantor.fullName, nationalCode: guarantor.nationalCode, customerNumber: guarantor.customerNumber,
          postalCode: clean(row[`کد پستی ضامن ${n}`]) || null,
          birthCertificateNumber: clean(row[`شماره شناسنامه/ثبت ضامن ${n}`]) || null,
          birthCertificateSerial: clean(row[`سریال شناسنامه ضامن ${n}`]) || null,
          birthDate: clean(row[`تاریخ تولد/ثبت ضامن ${n}`]) || null,
          fatherName: clean(row[`نام پدر ضامن ${n}`]) || null,
          birthPlace: clean(row[`صادر/محل ثبت ضامن ${n}`]) || clean(row[`صادره/محل ثبت ضامن ${n}`]) || null,
          residence: clean(row[`مقیم ضامن ${n}`]) || null,
          address: clean(row[`آدرس منزل ضامن ${n}`]) || null,
          workAddress: clean(row[`آدرس محل کار ضامن ${n}`]) || null,
          landline: clean(row[`تلفن منزل ضامن ${n}`]) || null,
          workPhone: clean(row[`تلفن محل کار ضامن ${n}`]) || null,
          mobile: clean(row[`موبایل ضامن ${n}`]) || null,
          occupation: clean(row[`شغل ضامن ${n}`]) || null,
          accountNumber: clean(row[`شماره حساب ضامن ${n}`]) || null,
          accountOpeningDate: clean(row[`تاریخ افتتاح حساب ضامن ${n}`]) || null,
          longTermDepositNumber: clean(row[`شماره سپرده بلندمدت ضامن ${n}`]) || clean(row[`شماره سپرده بلند مدت ضامن ${n}`]) || null,
          longTermDepositAmount: clean(row[`مبلغ سپرده بلندمدت ضامن ${n}`]) || clean(row[`مبلغ سپرده بلند مدت ضامن ${n}`]) || null,
        });
        if (!saved.customerNumber) throw new Error(`شماره مشتری ضامن ${n} برای ایجاد ارتباط الزامی است.`);
        await tx.contractCustomer.create({
          data: { facilityNumber: contractNumber, customerNumber: saved.customerNumber, role: guarantor.role },
        });
      }

      const allSerials = await tx.bayeganiRecord.findMany({
        where: { serial: { not: null } }, select: { serial: true, serialSort: true },
      });
      const serialSort = highestSerial(allSerials) + 1n;
      const serial = serialSort.toString();
      const facilityType = clean(row["نوع تسهیلات(انتخاب شود)"]);
      const duration = Number(digits(clean(row["مدت تسهیلات(به ماه)"]))) || 0;
      const classification = facilityType.includes("ضمان") ? "10"
        : facilityType.includes("خرید دین") ? "20"
        : facilityType.includes("رحمت غیر حضوری") ? "60"
        : facilityType.includes("رحمت حضوری") ? "61"
        : duration > 36 ? "50" : duration >= 24 ? "40" : duration > 0 ? "30" : "";
      const counterCode = clean(row["کد باجه"]);
      const counterName = clean(row["نام باجه"]);
      const archiveCode = counterCode && classification ? `${counterCode}-${classification}-${serial}` : null;
      const facilityNumberForArchive = contractNumber;
      const facilityTypeCode = contractNumber.trim().split(".")[1] ?? null;
      const facilityCode = facilityTypeCode
        ? await tx.facilityCode.findUnique({ where: { code: facilityTypeCode }, select: { code: true } })
        : null;
      const previousManual = await tx.bayeganiRecord.findFirst({
        where: { sourceFile: "ثبت دستی قرارداد", sheetName: "ثبت دستی قرارداد" },
        orderBy: { sourceRow: "desc" }, select: { sourceRow: true },
      });
      const rawData: Record<string, unknown> = {
        ...row, "شماره مشتری": borrower.customerNumber, "سریال": serial,
        "کد بایگانی": archiveCode ?? "", "وضعیت کنونی": "فعال",
        "نوع شخص": "حقیقی",
      };
      await tx.bayeganiRecord.create({
        data: {
          sourceFile: "ثبت دستی قرارداد", sheetName: "ثبت دستی قرارداد",
          sourceRow: (previousManual?.sourceRow ?? 0) + 1,
          facilityNumber: facilityNumberForArchive, personType: "حقیقی",
          customerNumber: borrower.customerNumber, archiveCode, facilityTitle: facilityType || "تسهیلات",
          serial, serialSort, classification: classification || null, counterName: counterName || null,
          counterCode: counterCode || null, counterLabel: counterCode && counterName ? `${counterCode}-${counterName}` : null,
          status: "فعال", startDate: data.contractDate, endDate: data.maturityDate,
          duration: data.contractDuration, installmentCount: clean(row["تعداد اقساط"]) || null,
          repaymentMethod: data.repaymentMethod, approvedAmount: data.facilityAmount,
          remainingAmount: data.facilityAmount, nationalId: borrowerNationalCode,
          facilityCode: facilityCode?.code ?? null, rawData: rawData as Prisma.InputJsonValue,
        },
      });

      return { contractDetailsId: contract.id, serial, archiveCode };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    console.error("Manual contract creation failed:", error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "ثبت قرارداد ناموفق بود." }, { status: 500 });
  }
}
