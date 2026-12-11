import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { buildPreview, cleanPrompt, guessTitle, parsePrompt } from "./lib/prompt";
import { supabase } from "./lib/supabase";

type Item = { id: string; title: string };

const INPUT = "w-full rounded-lg bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 placeholder:text-neutral-500 focus:ring-white/40";
const BUTTON = "rounded-lg bg-white px-4 py-2 text-sm font-medium text-black hover:bg-neutral-200 disabled:opacity-50";

function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const sync = () => setHash(location.hash);
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);
  return hash.slice(1) || "/";
}

function useItems() {
  const [items, setItems] = useState<Item[]>();
  const [error, setError] = useState("");
  const load = () =>
    supabase.from("prompts").select("id,title").order("created_at", { ascending: false }).then(({ data, error }) => {
      setItems(data ?? []);
      setError(error?.message ?? "");
    });
  useEffect(() => void load(), []);
  return { items, error, load };
}

/**
 * The prompt's result, running: its React component, or the stored page for a prompt that describes a whole page.
 * No allow-same-origin: uploaded code cannot reach this site's session or storage.
 */
function Preview({ prompt, page, className }: { prompt: string; page?: string | null; className: string }) {
  const html = useMemo(() => page || buildPreview(parsePrompt(prompt)), [prompt, page]);
  return <iframe title="Preview" sandbox="allow-scripts" srcDoc={html} className={className} />;
}

function Card({ id, title }: Item) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [row, setRow] = useState<{ prompt: string; preview_html: string | null }>();
  // shortcut: every card on screen runs its component live, store a screenshot per prompt once a page shows more than about a dozen
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      supabase.from("prompts").select("prompt,preview_html").eq("id", id).single().then(({ data }) => setRow(data ?? undefined));
    }, { rootMargin: "200px" });
    seen.observe(ref.current!);
    return () => seen.disconnect();
  }, [id]);
  return (
    <a ref={ref} href={`#/p/${id}`} className="group block">
      <div className="@container aspect-[16/10] overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10 transition group-hover:ring-white/30">
        {row && <Preview prompt={row.prompt} page={row.preview_html} className="thumb" />}
      </div>
      <p className="mt-2.5 truncate text-sm text-neutral-300 group-hover:text-white">{title}</p>
    </a>
  );
}

function Gallery({ query }: { query: string }) {
  const { items, error } = useItems();
  const shown = items?.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <h1 className="text-lg font-semibold">Components</h1>
      <p className="mt-1 text-sm text-neutral-400">Every prompt, with a live preview. Open one to copy it.</p>
      {error && <p role="alert" className="mt-6 text-sm text-red-400">{error}</p>}
      {shown?.length === 0 && !error && <p className="mt-6 text-sm text-neutral-500">Nothing here yet.</p>}
      <div className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
        {shown?.map((item) => <Card key={item.id} {...item} />)}
      </div>
    </>
  );
}

function Detail({ id }: { id: string }) {
  const [row, setRow] = useState<(Item & { prompt: string; preview_html: string | null }) | null>();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    supabase.from("prompts").select("id,title,prompt,preview_html").eq("id", id).maybeSingle().then(({ data }) => setRow(data));
  }, [id]);
  if (!row) return <p className="text-sm text-neutral-500">{row === null ? "This prompt does not exist." : "Loading…"}</p>;
  const copy = async () => {
    await navigator.clipboard.writeText(row.prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{row.title}</h1>
        <button type="button" onClick={copy} className={BUTTON}>{copied ? "Copied" : "Copy prompt"}</button>
      </div>
      <Preview prompt={row.prompt} page={row.preview_html} className="mt-5 h-[75vh] w-full rounded-xl bg-white ring-1 ring-white/10" />
      <details className="mt-5 rounded-xl bg-white/5 ring-1 ring-white/10">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Prompt</summary>
        <pre className="max-h-[60vh] overflow-auto border-t border-white/10 p-4 text-xs text-neutral-300">{row.prompt}</pre>
      </details>
    </>
  );
}

function Login() {
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { error } = await supabase.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
    setError(error?.message ?? "");
  };
  return (
    <form onSubmit={submit} className="grid max-w-sm gap-3">
      <h1 className="text-lg font-semibold">Admin sign in</h1>
      <label className="grid gap-1 text-sm text-neutral-400">Email<input name="email" type="email" required autoComplete="email" className={INPUT} /></label>
      <label className="grid gap-1 text-sm text-neutral-400">Password<input name="password" type="password" required autoComplete="current-password" className={INPUT} /></label>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <button className={BUTTON}>Sign in</button>
    </form>
  );
}

function NewPassword() {
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    const { error } = await supabase.auth.updateUser({ password, data: { must_change_password: false } });
    setError(error?.message ?? "");
  };
  return (
    <form onSubmit={submit} className="grid max-w-sm gap-3">
      <h1 className="text-lg font-semibold">Set a new password</h1>
      <p className="text-sm text-neutral-400">This account still uses its starting password. Choose your own to continue.</p>
      <label className="grid gap-1 text-sm text-neutral-400">New password<input name="password" type="password" required minLength={8} autoComplete="new-password" className={INPUT} /></label>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <button className={BUTTON}>Save password</button>
    </form>
  );
}

function Dashboard() {
  const { items, error: loadError, load } = useItems();
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState("");
  const guessed = useRef("");

  // every way in (paste, typing, file) goes through cleanPrompt, so what is stored never carries the 21st name
  const take = (text: string) => {
    const clean = cleanPrompt(text);
    setPrompt(clean);
    // a typed title stays; one filled in from an earlier paste follows the new prompt
    if (!title || title === guessed.current) setTitle((guessed.current = guessTitle(parsePrompt(clean))));
  };
  const denied = "Not saved. This account is not in the prompt_admins table.";
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("prompts").insert({ title: cleanPrompt(title).trim(), prompt, preview_html: page || null });
    setBusy(false);
    setError(error ? (error.code === "42501" ? denied : error.message) : "");
    if (error) return;
    setTitle("");
    setPrompt("");
    setPage("");
    load();
  };
  const remove = async (item: Item) => {
    if (!confirm(`Delete "${item.title}"?`)) return;
    // a delete the database refuses comes back as an empty result, not as an error
    const { data, error } = await supabase.from("prompts").delete().eq("id", item.id).select("id");
    setError(error?.message ?? (data?.length ? "" : denied));
    load();
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Admin</h1>
        <button type="button" onClick={() => supabase.auth.signOut()} className="text-sm text-neutral-400 hover:text-white">Sign out</button>
      </div>
      <form onSubmit={save} className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="grid content-start gap-3">
          <label className="grid gap-1 text-sm text-neutral-400">
            Prompt
            <textarea value={prompt} onChange={(e) => take(e.target.value)} required rows={14} placeholder="Paste the prompt here" className={`${INPUT} font-mono text-xs`} />
          </label>
          <label className="grid gap-1 text-sm text-neutral-400">
            Or pick a text file
            <input type="file" accept=".txt,.md,text/*" onChange={async (e) => { const file = e.target.files?.[0]; if (file) take(await file.text()); }} className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white" />
          </label>
          <label className="grid gap-1 text-sm text-neutral-400">
            Preview page, only for a prompt with no React code in it (one .html file)
            <input key={items?.length} type="file" accept=".html,.htm,text/html" onChange={async (e) => setPage(cleanPrompt((await e.target.files?.[0]?.text()) ?? ""))} className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white" />
          </label>
          <label className="grid gap-1 text-sm text-neutral-400">Title<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} className={INPUT} /></label>
          {(error || loadError) && <p role="alert" className="text-sm text-red-400">{error || loadError}</p>}
          <button disabled={busy} className={`${BUTTON} justify-self-start`}>{busy ? "Saving…" : "Publish"}</button>
        </div>
        <div>
          <p className="text-sm text-neutral-400">Preview</p>
          <div className="mt-1 h-[520px] overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10">
            {prompt && <Preview prompt={prompt} page={page} className="h-full w-full bg-white" />}
          </div>
        </div>
      </form>

      <h2 className="mt-10 text-sm font-semibold">Published ({items?.length ?? 0})</h2>
      <ul className="mt-3 divide-y divide-white/10 rounded-xl ring-1 ring-white/10">
        {items?.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <a href={`#/p/${item.id}`} className="truncate hover:underline">{item.title}</a>
            <button type="button" onClick={() => remove(item)} className="text-red-400 hover:text-red-300">Delete</button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Admin() {
  const [session, setSession] = useState<Session | null>();
  // fires once with the stored session, then on every sign in and out
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return null;
  if (!session) return <Login />;
  // shortcut: the flag is user metadata, which the account itself can clear, so this is a prompt and not a lock; move it to app_metadata if admins must be forced
  return session.user.user_metadata.must_change_password ? <NewPassword /> : <Dashboard />;
}

export default function App() {
  const route = useRoute();
  const [query, setQuery] = useState("");
  const link = (href: string, label: string) => (
    <a href={href} aria-current={`#${route}` === href ? "page" : undefined} className="rounded-lg px-3 py-2 text-sm text-neutral-400 hover:text-white aria-[current=page]:bg-white/10 aria-[current=page]:text-white">
      {label}
    </a>
  );
  return (
    <div className="min-h-screen md:flex">
      <aside className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3 md:w-56 md:flex-none md:flex-col md:items-stretch md:border-b-0 md:border-r">
        <a href="#/" className="px-3 py-2 text-base font-bold tracking-tight">devweb</a>
        <input type="search" aria-label="Search components" placeholder="Search" value={query} onChange={(e) => { setQuery(e.target.value); location.hash = "/"; }} className={`${INPUT} max-md:order-last`} />
        <nav className="flex gap-1 md:flex-col">
          {link("#/", "Home")}
          {link("#/admin", "Admin")}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-5 md:p-8">
        {route === "/admin" ? <Admin /> : route.startsWith("/p/") ? <Detail id={route.slice(3)} /> : <Gallery query={query} />}
      </main>
    </div>
  );
}
