CREATE TABLE "GuaranteeExtension" (
    "id" SERIAL NOT NULL,
    "formNumber" TEXT,
    "guaranteeNumber" TEXT,
    "company" TEXT,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GuaranteeExtension_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GuaranteeExtension_guaranteeNumber_idx" ON "GuaranteeExtension"("guaranteeNumber");
CREATE INDEX "GuaranteeExtension_createdAt_idx" ON "GuaranteeExtension"("createdAt");
