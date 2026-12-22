import { headers } from "next/headers";

export default async function Page() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3470";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);

  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "64px 24px" }}>
      <h1 style={{ lineHeight: 1.2 }}>The Questionable Knowledge Exam</h1>
      <p>Five questions about flamingos, wombats and other serious matters. It runs inside your AI app.</p>
      <p>Add this address as a custom MCP server, with no authentication:</p>
      <p>
        <code style={{ overflowWrap: "anywhere" }}>{`${local ? "http" : "https"}://${host}/mcp`}</code>
      </p>
      <p>Then start a new chat, choose the quiz and say “start the quiz”.</p>
    </main>
  );
}
