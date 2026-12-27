import type { Metadata } from "next";
import "./globals.css";
import packageJson from "../../package.json";

export const metadata: Metadata = {
  title: "Groundwork CRM | Investor workspace",
  description:
    "A focused deal pipeline, contact book, and follow-up hub for real estate investors.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.getItem('groundwork-theme')==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}",
          }}
        />
      </head>
      <body className="antialiased has-data-[slot=sidebar-wrapper]:[&>footer]:hidden">
        {children}
        <footer
          className="site-version-footer"
          aria-label="Application version"
        >
          Groundwork <span>v{packageJson.version}</span>
        </footer>
      </body>
    </html>
  );
}
