import { createMcpHandler } from "mcp-handler";
import { registerTools } from "@/lib/server";

const mcp = createMcpHandler(registerTools, {
  serverInfo: { name: "christmas-crackers", version: "2.0.0" },
});

/** The endpoint is public and holds no user data, so any origin may call it. */
function withCors(response: Response, request: Request): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", request.headers.get("Access-Control-Request-Headers") ?? "Content-Type");
  headers.set("Access-Control-Expose-Headers", "Mcp-Session-Id, Mcp-Protocol-Version");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

const handler = async (request: Request) => withCors(await mcp(request), request);

export { handler as GET, handler as POST, handler as DELETE };
export const OPTIONS = (request: Request) => withCors(new Response(null, { status: 204 }), request);
