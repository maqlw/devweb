import assert from "node:assert/strict";
import test from "node:test";
import { buildPreview, cleanPrompt, guessTitle, mendLineBreaks, parsePrompt } from "./prompt.ts";

const PROMPT = `Copy-paste this component:
\`\`\`tsx
my-card.tsx
// https://example.com/a?utm_source=21st&utm_medium=code
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
export default function MyCard({ n }: { n: number }) { return <motion.div className={cn("p-2")}><Button />{n}</motion.div>; }


demo.tsx
import MyCard from "@/components/ui/my-card";
export default function Demo() { return <MyCard n={1} />; }

\`\`\`
\`\`\`tsx
shadcn/button
export const Button = () => <button />;
\`\`\`
\`\`\`bash
npm i motion
\`\`\``;

test("cleanPrompt removes the 21st tracking and name", () => {
  const out = cleanPrompt(PROMPT + "\nfrom 21st.dev");
  assert.ok(out.includes("// https://example.com/a\n"));
  assert.ok(!/21st|utm_/.test(out));
});

test("cleanPrompt removes 21st links, package names and spellings without leaving stubs", () => {
  const out = cleanPrompt(
    'npx shadcn@latest add https://21st.dev/r/someone/card\n<img src="https://cdn.21st.dev/a/b.png" alt="x" />\nuse @21st-dev/magic or 21st-dev, seen on 21.st and 21ST.',
  );
  assert.equal(out, 'npx shadcn@latest add \n<img src="" alt="x" />\nuse  or , seen on  and ');
  assert.equal(cleanPrompt("Card from 21st.dev"), "Card from ");
  // ordinary numbers and words stay
  assert.equal(cleanPrompt("x21st 121st 21 students first"), "x21st 121st 21 students first");
});

test("parsePrompt splits the files of every code block", () => {
  const files = parsePrompt(PROMPT);
  assert.deepEqual(Object.keys(files), ["my-card", "demo", "button"]);
  assert.ok(files.demo.startsWith("import MyCard"));
  assert.equal(guessTitle(files), "My Card");
});

test("buildPreview maps local files and npm packages", () => {
  const html = buildPreview(parsePrompt(PROMPT));
  const { imports } = JSON.parse(html.match(/<script type="importmap">(.*)<\/script>/)![1]);
  assert.equal(imports["motion/react"], "https://esm.sh/motion/react?external=react,react-dom");
  assert.equal(imports.clsx, "https://esm.sh/clsx?external=react,react-dom");
  for (const local of ["@/components/ui/my-card", "@/components/ui/button", "@/lib/utils", "preview-entry"]) {
    assert.ok(imports[local].startsWith("data:text/javascript"), local);
  }
  assert.ok(!decodeURIComponent(imports["@/components/ui/my-card"]).includes(": number"));
});

test("buildPreview reports broken code and empty prompts in the page", () => {
  assert.match(buildPreview({ demo: "const = ;" }), /onerror\("SyntaxError/);
  assert.match(buildPreview({}), /No ```tsx code block/);
});

test("mendLineBreaks restores the escape in strings and regexes only", () => {
  const broken = 'const a = "one,\ntwo";\nconst r = /[",\n]/;\nconst j = <p title="a\nb">Don\'t\nworry {`t\n`}</p>;\n';
  assert.equal(mendLineBreaks(broken), 'const a = "one,\\ntwo";\nconst r = /[",\\n]/;\nconst j = <p title="a\nb">Don\'t\nworry {`t\n`}</p>;\n');
  const fine = 'const a = "x\\ny";\n';
  assert.equal(mendLineBreaks(fine), fine);
});
