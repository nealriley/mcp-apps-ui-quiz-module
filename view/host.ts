import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables, type McpUiHostContext } from "@modelcontextprotocol/ext-apps";

/** Everything the panels share: the link to the host, and a small DOM helper. */
export const app = new App(
  { name: "christmas-crackers", version: "2.0.0" },
  // Older hosts read this instead of the same list on the resource.
  "fullscreen" in document.body.dataset ? { availableDisplayModes: ["inline", "fullscreen"] } : {},
);

const root = document.getElementById("app")!;

// ---- ChatGPT's own per-panel storage. Other hosts lack it, and the panels work without it. ----

type ChatGptHost = {
  widgetState?: { privateContent?: unknown } | null;
  setWidgetState?: (state: { modelContent: null; privateContent: unknown; imageIds: string[] }) => unknown;
};
const chatGpt = () => (window as { openai?: ChatGptHost }).openai;

export const restore = <T>() => chatGpt()?.widgetState?.privateContent as T | undefined;
export const save = (state: unknown) => void chatGpt()?.setWidgetState?.({ modelContent: null, privateContent: state, imageIds: [] });

// ---- Conversation ----

type Context = { text: string; data: Record<string, unknown> };
let waiting: Context | null = null;
let sending = false;

/** Replaces what the assistant knows about this panel. Sends one at a time, so an older update can never arrive last. */
export async function shareContext(context: Context) {
  waiting = context;
  if (sending) return;
  sending = true;
  while (waiting) {
    const { text, data }: Context = waiting;
    waiting = null;
    try {
      await app.updateModelContext({ content: [{ type: "text", text }], structuredContent: data });
    } catch (e) {
      // The panel still works; the assistant just cannot see progress.
      console.warn("Could not share progress with the conversation", e);
    }
  }
  sending = false;
}

/** Sends a chat message as the user. Returns false if the host refuses. */
export async function sayInChat(message: string): Promise<boolean> {
  try {
    return !(await app.sendMessage({ role: "user", content: [{ type: "text", text: message }] })).isError;
  } catch (e) {
    console.warn("The host did not take the message", e);
    return false;
  }
}

/** A button that speaks for the user in chat. If the host refuses, it tells the user what to type. */
export function sayButton(label: string, message: string, className = ""): HTMLButtonElement {
  const button = el("button", { type: "button", className, textContent: label });
  button.onclick = async () => {
    button.disabled = true;
    const sent = await sayInChat(message);
    button.disabled = false;
    if (sent) return;
    document.querySelector(".say")?.remove();
    const hint = el("p", { className: "say note" }, `Type this in the chat: “${message}”`);
    hint.setAttribute("role", "status");
    button.parentElement?.after(hint);
  };
  return button;
}

/** Calls a tool on our own server. Throws an error whose message can be shown to the user. */
export async function callTool<T>(name: string, args: Record<string, unknown>, failure: string): Promise<T> {
  let response;
  try {
    response = await app.callServerTool({ name, arguments: args });
  } catch (e) {
    console.error(e);
    throw new Error(failure);
  }
  if (response.isError || !response.structuredContent) {
    const text = response.content?.find((c) => c.type === "text");
    throw new Error(text?.type === "text" ? text.text : failure);
  }
  return response.structuredContent as T;
}

// ---- Rendering ----

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** For drawings that are part of this file. Never pass text from a tool or a user. */
export function drawing(svg: string, className: string): HTMLElement {
  const box = el("div", { className, innerHTML: svg });
  box.setAttribute("aria-hidden", "true");
  return box;
}

export function errorBox(text: string): HTMLElement {
  const box = el("p", { className: "error" }, text);
  box.setAttribute("role", "alert");
  return box;
}

/** `look` picks the colours in style.css. `moveFocus` puts screen reader and keyboard users at the start of the new step. */
export function show(look: string, nodes: Node[], moveFocus = true) {
  document.body.className = look;
  root.replaceChildren(...nodes);
  if (!moveFocus) return;
  (root.querySelector<HTMLElement>("[data-focus]") ?? root.querySelector("h2"))?.focus({ preventScroll: true });
}

export function applyHost(context: McpUiHostContext) {
  if (context.theme) applyDocumentTheme(context.theme);
  if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
  if (context.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
}
