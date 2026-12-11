ALTER TABLE "BankDetails"
  ADD COLUMN "ChairCreditCommittee" TEXT,
  ADD COLUMN "CreditCommitteeMember1" TEXT,
  ADD COLUMN "CreditCommitteeMember2" TEXT;

-- Upsert the Gonabad branch details by branch code without disturbing other branches.
INSERT INTO "BankDetails" (
  "bankName",
  "branchName",
  "branchCode",
  "branchPostalCode",
  "branchPhone",
  "branchAddress",
  "branchManager",
  "ChairCreditCommittee",
  "CreditCommitteeMember1",
  "CreditCommitteeMember2",
  "createdAt",
  "updatedAt"
)
SELECT
  'پست بانک ایران',
  'گناباد',
  '1538',
  NULL,
  '57251030',
  'گناباد-خیابان امام خمینی-نبش امام خمینی 10',
  'صالح باقری قنبرآبادی',
  'مرتضی فتح نیا',
  'مهری مصطفوی',
  'علی اکبر خدادای',
  NOW(),
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM "BankDetails" WHERE "branchCode" = '1538'
);

UPDATE "BankDetails"
SET
  "bankName" = 'پست بانک ایران',
  "branchName" = 'گناباد',
  "branchPostalCode" = NULL,
  "branchPhone" = '57251030',
  "branchAddress" = 'گناباد-خیابان امام خمینی-نبش امام خمینی 10',
  "branchManager" = 'صالح باقری قنبرآبادی',
  "ChairCreditCommittee" = 'مرتضی فتح نیا',
  "CreditCommitteeMember1" = 'مهری مصطفوی',
  "CreditCommitteeMember2" = 'علی اکبر خدادای',
  "updatedAt" = NOW()
WHERE "branchCode" = '1538';
