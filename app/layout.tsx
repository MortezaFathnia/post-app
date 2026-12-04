import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import PersianDigits from "@/components/PersianDigits";

export const metadata: Metadata = {
  title: "Contract Generator",
  description: "Contract Generator",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <PersianDigits />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
