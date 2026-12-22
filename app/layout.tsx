import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "The Questionable Knowledge Exam",
  description: "A five-question quiz that runs inside AI apps as an MCP App.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, colorScheme: "light dark", fontFamily: "system-ui, sans-serif", lineHeight: 1.6 }}>
        {children}
      </body>
    </html>
  );
}
