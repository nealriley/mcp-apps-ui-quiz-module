import { headers } from "next/headers";

export default async function Page() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3470";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);

  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "64px 24px" }}>
      <h1 style={{ lineHeight: 1.2 }}>Christmas Crackers</h1>
      <p>Pull a cracker, groan at the jokes, then sit in the chair and prove you know your specialist subject. It all runs inside your AI app.</p>
      <p>Add this address as a custom MCP server, with no authentication:</p>
      <p>
        <code style={{ overflowWrap: "anywhere" }}>{`${local ? "http" : "https"}://${host}/mcp`}</code>
      </p>
      <p>Then start a new chat, choose the app and say “pull a cracker” or “my specialist subject is biscuits”.</p>
    </main>
  );
}
