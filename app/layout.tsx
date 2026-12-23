import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Christmas Crackers",
  description: "Cracker jokes and a quiz on your specialist subject, inside your AI app.",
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
