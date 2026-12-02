import { notFound } from "next/navigation";
import { readFile } from "fs/promises";
import path from "path";

import { prisma } from "@/lib/prisma";
import {
  getContractTemplate,
} from "@/lib/templates/contract-templates";
import { getTemplateData } from "@/lib/templates/template-data";

import TemplateToolbar from "./TemplateToolbar";

type PageProps = {
  params: Promise<{
    id: string;
    template: string;
  }>;
};

function getTemplateFolder(contractType: string): string {
  switch (contractType) {
    case "MORABAHA":
      return "morabaha";

    case "CREDIT_CARD":
      return "credit-card";

    case "DEBT_DISCOUNTING":
      return "debt-discounting";

    case "INTEREST_FREE_LOAN":
      return "interest-free-loan";

    default:
      throw new Error(
        `Unsupported contract type: ${contractType}`,
      );
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function replaceTemplate(
  html: string,
  data: Record<string, unknown>,
): string {
  return html.replace(
    /{{\s*([^{}]+?)\s*}}/g,
    (_, key: string) => {
      const value = data[key.trim()];
      if (value === null || value === undefined) return "";
      if (typeof value === "object") return "";
      return escapeHtml(String(value));
    },
  );
}

export default async function TemplatePage({
  params,
}: PageProps) {
  const { id, template } = await params;

  const customerId = Number(id);

  if (!Number.isInteger(customerId)) {
    notFound();
  }

  // The URL is built with ContractDetails.id (see the template-selection
  // page), not Customer.id. Load the contract first, then resolve its borrower.
  const contract = await prisma.contractDetails.findUnique({
    where: { id: customerId },
    include: {
      customerLinks: {
        include: { customer: true },
      },
    },
  });

  if (!contract) {
    notFound();
  }

  // ContractDetails.customer is not present in the generated Prisma client
  // used by this project; resolve the applicant through ContractCustomer.
  const borrowerLink = contract.customerLinks.find(
    (link) => link.role === "BORROWER",
  );
  const customer = borrowerLink?.customer;

  if (!customer) {
    notFound();
  }

  const templateDefinition = getContractTemplate(
    contract.contractType,
    template,
  );

  if (!templateDefinition) {
    notFound();
  }

  const folder = getTemplateFolder(
    contract.contractType,
  );

  const templatePath = path.join(
    process.cwd(),
    "templates",
    folder,
    templateDefinition.file,
  );

  let templateHtml: string;

  try {
    templateHtml = await readFile(
      templatePath,
      "utf8",
    );
  } catch {
    throw new Error(
      `Template file not found: ${templatePath}`,
    );
  }

  // Contract fields take precedence, while applicant/person fields come from
  // the borrower linked to this contract. Keep the existing template mapper.
  const templateData = getTemplateData({
    ...customer,
    ...contract,
    type: customer.personType === "حقوقی" ? "COMPANY" : "INDIVIDUAL",
    companyName: customer.companyName,
    name: customer.name,
    lastName: customer.lastName,
  });

  const replacedHtml = replaceTemplate(
    templateHtml,
    templateData,
  );

  // All generated documents share one stylesheet so typography and A4 print
  // settings stay consistent across contract, request, approval and commitment.
  const sharedStylePath = path.join(
    process.cwd(),
    "templates",
    "shared",
    "template.css",
  );
  const sharedStyles = await readFile(sharedStylePath, "utf8");
  const sharedStyleTag = `<style id="shared-template-styles">${sharedStyles}</style>`;
  const generatedHtml = /<\/head\s*>/i.test(replacedHtml)
    ? replacedHtml.replace(/<\/head\s*>/i, `${sharedStyleTag}</head>`)
    : /<html[\s>]/i.test(replacedHtml)
      ? replacedHtml.replace(/<body\b/i, `${sharedStyleTag}<body`)
      : `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">${sharedStyleTag}</head><body>${replacedHtml}</body></html>`;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f3f4f6",
      }}
    >
      <TemplateToolbar
        backUrl={`/template/${customer.id}`}
      />

      <main
        style={{
          padding: "20px",
        }}
      >
        <iframe
          title={templateDefinition.title}
          srcDoc={generatedHtml}
          className="template-preview-frame"
          style={{
            display: "block",
            width: "100%",
            height: "calc(100vh - 90px)",
            minHeight: "900px",
            border: "none",
            background: "white",
          }}
        />
      </main>
    </div>
  );
}