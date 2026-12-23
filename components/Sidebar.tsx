"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useTheme } from "@/components/ThemeProvider";

const menuItems = [
  { title: "داشبورد", href: "/dashboard", icon: "▦", description: "نمای کلی سامانه" },
  {
    title: "مدیریت قراردادها",
    href: "/dashboard/contracts/archive",
    icon: "▤",
    description: "مدیریت و ثبت قراردادها",
    children: [
      { title: "آرشیو قراردادها", href: "/dashboard/contracts/archive", icon: "▤", description: "مشاهده و جستجوی قراردادهای ثبت‌شده" },
      { title: "بارگذاری درخواست قرارداد", href: "/dashboard/upload", icon: "⇧", description: "بارگذاری درخواست و اطلاعات قرارداد از طریق فایل Excel" },
      { title: "ثبت قرارداد جدید", href: "/dashboard/contracts/new", icon: "+", description: "ثبت دستی قرارداد به‌صورت مرحله‌ای" },
    ],
  },
  {
    title: "ضمانتنامه",
    href: "/dashboard/guarantees/extension",
    icon: "▣",
    description: "مدیریت ضمانت‌نامه‌ها",
    children: [
      { title: "تمدید ضمانتنامه", href: "/dashboard/guarantees/extension", icon: "↻", description: "تکمیل و چاپ فرم تمدید ضمانت‌نامه" },
      { title: "بایگانی ضمانتنامه", href: "/dashboard/guarantees/archive", icon: "▤", description: "بارگذاری و مشاهده اطلاعات ضمانتنامه‌ها" },
    ],
  },
  {
    title: "خرید دین",
    href: "/dashboard/debt-discounting-facilities",
    icon: "▣",
    description: "مدیریت اسناد خرید دین",
    children: [
      { title: "پرونده های خرید دین", href: "/dashboard/debt-discounting-facilities", icon: "▦", description: "مدیریت پرونده های خرید دین" },
      { title: "بایگانی اسناد خرید دین", href: "/dashboard/debt-documents", icon: "▤", description: "مشاهده و جستجوی اسناد ثبت‌شده" },
      { title: "بارگذاری اسناد جدید خرید دین", href: "/dashboard/debt-documents/upload", icon: "⇧", description: "ثبت فایل جدید خرید دین" },
      { title: "افزودن چک جدید", href: "/dashboard/debt-documents/checks/new", icon: "＋", description: "ثبت دستی اطلاعات چک" },
      { title: "پاکسازی گزارش روزانه", href: "/dashboard/debt-documents/daily-report-cleanup", icon: "⌕", description: "حذف مبالغ متناظر واریز و برداشت" },
      { title: "پاکسازی چک های گزارش روزانه", href: "/dashboard/debt-documents/daily-report-check-cleanup", icon: "⌕", description: "تطبیق سریال و مبلغ چک با گزارش روزانه" },
    ],
  },
  {
    title: "بایگانی تسهیلات",
    href: "/dashboard/bayegani",
    icon: "▣",
    description: "مدیریت آرشیو و ثبت رکورد تسهیلات",
    children: [
      { title: "آرشیو بایگانی تسهیلات", href: "/dashboard/bayegani", icon: "▤", description: "مشاهده و جستجوی رکوردهای بایگانی تسهیلات" },
      { title: "ثبت رکورد جدید", href: "/dashboard/bayegani/new", icon: "+", description: "ثبت دستی رکورد جدید تسهیلات" },
    ],
  },
  {
    title: "ماشین حساب",
    href: "/dashboard/calculator/loan-installment",
    icon: "⌗",
    description: "ابزارهای محاسباتی",
    children: [
      { title: "محاسبه اقساط وام", href: "/dashboard/calculator/loan-installment", icon: "∑", description: "محاسبه مبلغ قسط و جدول بازپرداخت" },
    ],
  },
  {
    title: "تنظیمات",
    href: "/dashboard/settings",
    icon: "⚙",
    description: "فهرست‌های مرجع",
    children: [
      { title: "مدیریت کد و نام باجه", href: "/dashboard/settings", icon: "▤", description: "فهرست باجه‌ها" },
      { title: "فهرست بانک‌ها", href: "/dashboard/settings/banks", icon: "▤", description: "نام و شناسه بانک‌ها" },
      { title: "اطلاعات بانک و شعب", href: "/dashboard/settings/bank-details", icon: "▤", description: "ثبت و ویرایش اطلاعات بانک و شعب" },
      { title: "اطلاعات باجه", href: "/dashboard/settings/counter-details", icon: "▤", description: "ثبت اطلاعات باجه، کارگزار و نماینده بانک" },
      { title: "مدیریت کد و نام تسهیلات", href: "/dashboard/settings/facility-codes", icon: "▤", description: "فهرست مرجع انواع تسهیلات" },
      { title: "طبقه‌بندی تسهیلات", href: "/dashboard/settings/facility-classifications", icon: "▤", description: "مدیریت طبقه، نوع و مدت تسهیلات" },
    ],
  },
];

function isActivePath(pathname: string, href: string) {
  // Keep Dashboard active only on /dashboard, not on its child routes.
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeParent = menuItems.find((item) =>
    "children" in item && item.children?.some((child) =>
      pathname === child.href || pathname.startsWith(`${child.href}/`)
    )
  );
  const [expandedMenu, setExpandedMenu] = useState<string | null>(
    activeParent && "children" in activeParent ? activeParent.href : null
  );
  const { theme, toggleTheme } = useTheme();

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          aria-label={mobileOpen ? "بستن منو" : "باز کردن منو"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-xl text-slate-700 hover:bg-slate-50"
        >
          {mobileOpen ? "×" : "☰"}
        </button>
        <Link href="/dashboard" className="font-bold text-slate-900">
          سامانه مدیریت قراردادها
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "فعال‌سازی تم روشن" : "فعال‌سازی تم تیره"}
          title={theme === "dark" ? "تم روشن" : "تم تیره"}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-lg text-slate-700 transition hover:bg-slate-100"
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
      </header>

      {mobileOpen && (
        <button
          type="button"
          aria-label="بستن منو"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
        />
      )}

      <aside
        className={`fixed right-0 top-0 z-40 flex h-screen w-72 max-w-[85vw] flex-col pb-6 border-l border-slate-200 bg-white shadow-xl transition-transform duration-200 lg:w-64 lg:translate-x-0 lg:shadow-none ${
          mobileOpen ? "translate-x-0" : "translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="border-b border-slate-100 px-6 py-6">
          <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-xl font-bold text-white shadow-sm">
              پ
            </span>
            <span>
              <span className="block text-base font-extrabold text-slate-900">سامانه قراردادها</span>
              <span className="mt-1 block text-xs text-slate-500">مدیریت و ثبت تسهیلات</span>
            </span>
          </Link>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-6">
          <p className="mb-3 px-3 text-[11px] font-bold tracking-wide text-slate-400">منوی اصلی</p>
          <nav aria-label="منوی اصلی">
            <ul className="space-y-1.5">
              {menuItems.map((item) => {
                const hasChildren = "children" in item && !!item.children?.length;
                const childActive = hasChildren && !!item.children?.some((child) => pathname === child.href);
                // A parent with child links should not also look selected when one of its children is active.
                const active = hasChildren
                  ? pathname === item.href && !item.children?.some((child) => child.href === pathname)
                  : isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    {hasChildren ? (
                      <button type="button" onClick={() => {
                        const opening = expandedMenu !== item.href;
                        setExpandedMenu(opening ? item.href : null);
                        if (opening && item.children?.[0]) router.push(item.children[0].href);
                        setMobileOpen(false);
                      }} aria-expanded={expandedMenu === item.href}
                        className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-right transition ${childActive || active ? "bg-blue-600 text-white shadow-md shadow-blue-600/15" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg ${childActive || active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600 group-hover:bg-white"}`} aria-hidden="true">{item.icon}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">{item.title}</span>
                          <span className={`mt-0.5 block text-[11px] ${childActive || active ? "text-blue-100" : "text-slate-400"}`}>{item.description}</span>
                        </span>
                        <span aria-hidden="true" className="text-xs">{expandedMenu === item.href ? "⌃" : "⌄"}</span>
                      </button>
                    ) : (
                      <Link href={item.href} onClick={() => setMobileOpen(false)}
                        aria-current={pathname === item.href ? "page" : undefined}
                        className={`group flex items-center gap-3 rounded-xl px-3 py-3 text-right transition ${active ? "bg-blue-600 text-white shadow-md shadow-blue-600/15" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg ${active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600 group-hover:bg-white"}`} aria-hidden="true">{item.icon}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">{item.title}</span>
                          <span className={`mt-0.5 block text-[11px] ${active ? "text-blue-100" : "text-slate-400"}`}>{item.description}</span>
                        </span>
                      </Link>
                    )}
                    {"children" in item && expandedMenu === item.href && item.children && (
                      <ul className="mr-6 mt-1 space-y-1 border-r border-slate-200 pr-3">
                        {item.children.map((child) => {
                          const childActive = pathname === child.href;
                          return (
                            <li key={child.href}>
                              <Link
                                href={child.href}
                                onClick={() => setMobileOpen(false)}
                                aria-current={childActive ? "page" : undefined}
                                className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-right text-sm transition ${
                                  childActive
                                    ? "bg-blue-50 font-semibold text-blue-700"
                                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                }`}
                              >
                                <span aria-hidden="true">{child.icon}</span>
                                <span>{child.title}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="mt-auto p-4">
          <button
            type="button"
            onClick={toggleTheme}
            className="mb-3 flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            aria-label={theme === "dark" ? "فعال‌سازی تم روشن" : "فعال‌سازی تم تیره"}
          >
            <span>{theme === "dark" ? "تم روشن" : "تم تیره"}</span>
            <span aria-hidden="true" className="text-lg">{theme === "dark" ? "☀" : "☾"}</span>
          </button>
          <p className="mt-4 text-center text-[10px] text-slate-400">سامانه مدیریت قراردادها</p>
        </div>
      </aside>
    </>
  );
}
