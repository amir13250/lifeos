import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import { AppProviders } from "@/shell/providers";
import { AppShell } from "@/shell/AppShell";

export const metadata: Metadata = {
  title: { default: "LifeOS | سیستم مدیریت زندگی", template: "%s | LifeOS" },
  description: "LifeOS؛ سیستم جامع مدیریت زندگی شخصی، آفلاین‌محور و فارسی",
  applicationName: "LifeOS",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "LifeOS", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f5f4fb" }, { media: "(prefers-color-scheme: dark)", color: "#0a0c18" }],
};

const themeInit = `try{var t=localStorage.getItem('lifeos.theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.classList.toggle('dark',t==='dark')}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
