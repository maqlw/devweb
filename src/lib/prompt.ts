// All three come from sucrase's one CommonJS build: mixing it with the package's default build would ship the compiler twice.
// shortcut: the tokenizer is not public sucrase API, the lockfile pins it; recheck these paths when sucrase is upgraded
import { transform } from "sucrase/dist/index.js";
import { parse } from "sucrase/dist/parser/index.js";
import { TokenType as tt } from "sucrase/dist/parser/tokenizer/types.js";

/** File name without folder or extension -> source. */
export type Files = Record<string, string>;

const ESM = "https://esm.sh/";

/** Removes the 21st branding a copied prompt carries: its tracking parameters, its links and its name. */
export const cleanPrompt = (text: string) =>
  text
    .replace(/[?&]utm_\w+=[^\s"'`)&]*/g, "")
    // whole links go first, so no "https:///r/name" stub stays behind
    .replace(/(https?:)?\/\/[\w.-]*21st\.dev[^\s"'`)<>]*/gi, "")
    .replace(/@21st[\w.-]*(\/[\w.-]+)?|\b21\.?st\b[\w.-]*/gi, "");

const base = (path: string) => path.replace(/^.*\//, "").replace(/\.[jt]sx?$/, "");

/** Reads the code blocks of a prompt. Each block opens with its file name; a bare "name.tsx" line starts the next file. */
export function parsePrompt(text: string): Files {
  const files: Files = {};
  for (const [, block] of text.matchAll(/```[jt]sx?\n([\s\S]*?)\n```/g)) {
    let name = "";
    for (const [i, line] of block.split("\n").entries()) {
      if (i === 0 || /^[\w./@-]+\.[jt]sx?$/.test(line)) files[(name = base(line.trim()))] = "";
      else files[name] += line + "\n";
    }
  }
  return files;
}

/**
 * Some sites copy a prompt with the "\n" inside a string or regex turned into a real line break,
 * which is not valid JavaScript. This puts the escape back. A JSX attribute may span lines, so those stay.
 */
export function mendLineBreaks(code: string) {
  const { tokens } = parse(code, true, true, false);
  let out = "";
  let at = 0;
  tokens.forEach((token, i) => {
    if (token.type !== tt.string && token.type !== tt.regexp) return;
    const text = code.slice(token.start, token.end);
    if (!text.includes("\n") || (tokens[i - 1]?.type === tt.eq && tokens[i - 2]?.type === tt.jsxName)) return;
    out += code.slice(at, token.start) + text.replace(/\r?\n/g, "\\n");
    at = token.end;
  });
  return out + code.slice(at);
}

export const guessTitle = (files: Files) =>
  (Object.keys(files).find((name) => name !== "demo") ?? "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

// The shadcn colour names that components expect Tailwind to know.
const TOKENS: Record<string, string> = {
  background: "#fff", foreground: "#0a0a0a", card: "#fff", "card-foreground": "#0a0a0a",
  popover: "#fff", "popover-foreground": "#0a0a0a", primary: "#171717", "primary-foreground": "#fafafa",
  secondary: "#f5f5f5", "secondary-foreground": "#171717", muted: "#f5f5f5", "muted-foreground": "#737373",
  accent: "#f5f5f5", "accent-foreground": "#171717", destructive: "#e7000b", border: "#e5e5e5", input: "#e5e5e5", ring: "#a1a1a1",
};
const THEME = `@custom-variant dark (&:is(.dark *));
@theme inline{${Object.keys(TOKENS).map((k) => `--color-${k}:var(--${k})`).join(";")}}
:root{${Object.entries(TOKENS).map(([k, v]) => `--${k}:${v}`).join(";")}}
body{margin:0;background:var(--background);color:var(--foreground)}`;

const CN = `import{clsx}from"clsx";import{twMerge}from"tailwind-merge";export const cn=(...a)=>twMerge(clsx(a));`;
const ENTRY = `import{createRoot}from"react-dom/client";import{createElement}from"react";import*as M from"preview-entry";
createRoot(document.getElementById("root")).render(createElement(M.default??Object.values(M).find(v=>typeof v=="function")));`;

const dataUrl = (js: string) => "data:text/javascript;charset=utf-8," + encodeURIComponent(js);
// "<" escaped so no value can close the <script> it sits in
const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

const page = (imports: Record<string, string>, error?: string) => `<!doctype html><html><head><meta charset="utf-8">
<script>onerror=m=>{const p=document.createElement("pre");p.style="color:#c00;padding:16px;white-space:pre-wrap";p.textContent=m;document.documentElement.append(p)};onunhandledrejection=e=>onerror(e.reason)</script>
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
<style type="text/tailwindcss">${THEME}</style>
<script type="importmap">${json({ imports })}</script>
</head><body><div id="root"></div>
${error === undefined ? `<script type="module">${ENTRY}</script>` : `<script>onerror(${json(error)})</script>`}
</body></html>`;

/**
 * Turns the files of a prompt into one HTML document for a sandboxed iframe.
 * The browser does the bundling: every file becomes a data: module, an import map
 * joins them, and npm packages come from esm.sh. Tailwind compiles in the page.
 */
export function buildPreview(files: Files): string {
  const entry = "demo" in files ? "demo" : Object.keys(files)[0];
  if (!entry) return page({}, "No ```tsx code block found in this prompt.");
  try {
    const js: Files = {};
    for (const name in files) {
      js[name] = transform(mendLineBreaks(files[name]), { transforms: ["typescript", "jsx"], jsxRuntime: "automatic", production: true }).code;
    }
    const imports: Record<string, string> = {
      // every package shares this one React: ?external leaves their "react" import to this map
      react: ESM + "react@19",
      "react/jsx-runtime": ESM + "react@19/jsx-runtime",
      "react-dom": ESM + "react-dom@19?external=react",
      "react-dom/client": ESM + "react-dom@19/client?external=react",
      "@/lib/utils": dataUrl(CN),
      "preview-entry": dataUrl(js[entry]),
    };
    for (const code of [...Object.values(js), CN]) {
      for (const [, spec] of code.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
        if (spec in imports || /^[./]|^https?:/.test(spec)) continue;
        // shortcut: local files are matched by name under "@/" only, add "./" imports when a prompt needs them
        if (!spec.startsWith("@/")) imports[spec] = ESM + spec + "?external=react,react-dom";
        else if (base(spec) in js) imports[spec] = dataUrl(js[base(spec)]);
      }
    }
    return page(imports);
  } catch (error) {
    return page({}, String(error));
  }
}
