export type TemplateDefinition = {
  id: string;
  title: string;
  description: string;
  file: string;
};

export type ContractTemplateSet = {
  id: string;
  title: string;
  templates: TemplateDefinition[];
};

export const contractTemplateSets: ContractTemplateSet[] = [
  {
    id: "MORABAHA",
    title: "مرابحه",

    templates: [
      {
        id: "request",
        title: "درخواست",
        description: "فرم درخواست تسهیلات مرابحه",
        file: "request.html",
      },

      {
        id: "contract",
        title: "قرارداد",
        description:
          "قرارداد مرابحه برای تسهیلات سررسیدی و اقساط",
        file: "contract.html",
      },

      {
        id: "commitment",
        title: "تعهدنامه",
        description: "تعهدنامه مرتبط با قرارداد مرابحه",
        file: "commitment.html",
      },

      {
        id: "non-novation",
        title: "تعهدنامه عدم تبدیل تعهد",
        description: "فرم تعهدنامه عدم تبدیل تعهد و تحویل چک یا سفته",
        file: "non-novation.html",
      },

      {
        id: "approval",
        title: "مصوبه",
        description: "مصوبه تسهیلات مرابحه",
        file: "approval.html",
      },
      {
        id: "summary",
        title: "خلاصه پرونده",
        description: "گزارش خلاصه پرونده تسهیلات",
        file: "summary.html",
      },
      {
        id: "annex",
        title: "الحاقیه قرارداد",
        description: "الحاقیه درج شرط وجه التزام تأخیر تأدیه دین",
        file: "annex.html",
      },


    ],
  },

  {
    id: "INTEREST_FREE_LOAN",
    title: "قرض الحسنه",
    templates: [
      {
        id: "request",
        title: "درخواست",
        description: "فرم درخواست تسهیلات قرض الحسنه",
        file: "request.html",
      },
      {
        id: "contract",
        title: "قرارداد قرض الحسنه",
        description: "قرارداد قرض الحسنه",
        file: "contract.html",
      },

      {
        id: "non-novation",
        title: "تعهدنامه عدم تبدیل تعهد",
        description: "فرم تعهدنامه عدم تبدیل تعهد و تحویل چک یا سفته",
        file: "non-novation.html",
      },
      {
        id: "approval",
        title: "مصوبه",
        description: "مصوبه تسهیلات قرض الحسنه",
        file: "approval.html",
      },
      {
        id: "summary",
        title: "خلاصه پرونده",
        description: "گزارش خلاصه پرونده تسهیلات",
        file: "summary.html",
      },
      {
        id: "annex",
        title: "الحاقیه قرارداد",
        description: "الحاقیه درج شرط وجه التزام تأخیر تأدیه دین",
        file: "annex.html",
      },


    ],
  },

  {
    id: "CREDIT_CARD",
    title: "مرابحه کارت اعتباری",

    templates: [
      {
        id: "contract",
        title: "قرارداد",
        description: "قرارداد مرابحه کارت اعتباری",
        file: "contract.html",
      },

      {
        id: "non-novation",
        title: "تعهدنامه عدم تبدیل تعهد",
        description: "فرم تعهدنامه عدم تبدیل تعهد و تحویل چک یا سفته",
        file: "non-novation.html",
      },
      {
        id: "approval",
        title: "مصوبه",
        description: "مصوبه تسهیلات مرابحه کارت اعتباری",
        file: "approval.html",
      },
      {
        id: "summary",
        title: "خلاصه پرونده",
        description: "گزارش خلاصه پرونده تسهیلات",
        file: "summary.html",
      },
      {
        id: "annex",
        title: "الحاقیه قرارداد",
        description: "الحاقیه درج شرط وجه التزام تأخیر تأدیه دین",
        file: "annex.html",
      },


    ],
  },
  {
    id: "DEBT_DISCOUNTING",
    title: "خرید دین",
    templates: [
      {
        id: "contract",
        title: "قرارداد خرید دین",
        description: "قرارداد تسهیلات خرید دین",
        file: "contract.html",
      },
      {
        id: "commitment",
        title: "تعهدنامه",
        description: "تعهدنامه مرتبط با قرارداد خرید دین",
        file: "commitment.html",
      },
      {
        id: "non-novation",
        title: "تعهدنامه عدم تبدیل تعهد",
        description: "فرم تعهدنامه عدم تبدیل تعهد و تحویل چک یا سفته",
        file: "non-novation.html",
      },
      {
        id: "approval",
        title: "مصوبه",
        description: "مصوبه تسهیلات خرید دین",
        file: "approval.html",
      },
      {
        id: "summary",
        title: "خلاصه پرونده",
        description: "گزارش خلاصه پرونده تسهیلات",
        file: "summary.html",
      },
      {
        id: "annex",
        title: "الحاقیه قرارداد",
        description: "الحاقیه درج شرط وجه التزام تأخیر تأدیه دین",
        file: "annex.html",
      },
    ],
  },
];

export function getContractTemplateSet(
  contractType: string
): ContractTemplateSet | undefined {
  return contractTemplateSets.find(
    (item) => item.id === contractType
  );
}

export function getContractTemplate(
  contractType: string,
  templateId: string
): TemplateDefinition | undefined {
  const templateSet =
    getContractTemplateSet(contractType);

  return templateSet?.templates.find(
    (template) => template.id === templateId
  );
}