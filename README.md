# devweb

A gallery of UI prompts. Every prompt is shown as a live preview of the component it describes; open one to copy the prompt.

- **Home** (`#/`): the gallery, with search.
- **Prompt** (`#/p/<id>`): full-size live preview, the prompt text, and a copy button.
- **Admin** (`#/admin`): sign in, paste a prompt (or pick a text file), check the preview, publish. Delete from the list below the form.

## How a preview works

`src/lib/prompt.ts` reads the code blocks of the prompt (the component file, `demo.tsx`, and any dependency blocks), compiles the TypeScript in the browser, and builds one HTML document for a sandboxed iframe. npm packages load from esm.sh and Tailwind compiles in the page, so nothing is built on a server. The demo component is what renders.

A prompt that describes a whole page and carries no React code has nothing to compile. For those, the admin form takes one `.html` file, stored in `preview_html`, and the iframe shows that page instead.

On the way in, the admin form removes the 21st name and its `utm_` tracking parameters from the prompt.

## Setup

1. Run `supabase/schema.sql` in a Supabase project.
2. Create your user in Supabase (Authentication → Users → Add user), then make it an admin:
   `insert into public.prompt_admins select id from auth.users where email = 'you@example.com';`
3. `.env` holds the project URL and publishable key. Both are public values the browser receives anyway; change them there to point at another project.

```bash
npm install
npm run dev
```

`npm run build` writes a static site to `dist/` that any static host can serve. `npm test` runs the parser tests.

## Known limits

- Gallery cards run their components live. Past about a dozen cards on screen this gets heavy; storing a screenshot per prompt is the upgrade.
- A prompt's local files are found by name under `@/…` imports. Relative imports (`./x`) between prompt files are not resolved.
