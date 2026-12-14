"use client";
import { useEffect, useRef, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const SUGGESTIONS = [
  "Summarize this document",
  "What are the key concepts?",
  "List the important definitions",
  "Give me 5 questions to revise",
];

type Message = {
  role: "user" | "assistant" | "system" | "error";
  text: string;
  sources?: string[];
};

// The backend returns paths such as "uploads\file.pdf"
const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

async function request(path: string, init?: RequestInit) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const code = localStorage.getItem("access_code");
    const headers = new Headers(init?.headers);
    if (code) headers.set("X-Access-Code", code);

    const res = await fetch(`${API_URL}${path}`, { ...init, headers });

    // Wrong or missing access code: ask once, remember it, and try again
    if (res.status === 401 && attempt === 0) {
      const entered = window.prompt("Enter the access code for this demo:");
      if (entered) {
        localStorage.setItem("access_code", entered);
        continue;
      }
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : `The server returned error ${res.status}.`);
    }
    return res.json();
  }
  throw new Error("Access code required.");
}

const errorText = (err: unknown) =>
  err instanceof TypeError
    ? "Can't reach the backend. Check that it is running on port 8000."
    : err instanceof Error
      ? err.message
      : "Something went wrong.";

// Answers use **bold** for key terms; render it without adding a Markdown library
const withBold = (text: string) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

function Icon({ d, className = "size-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  file: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8m-5-5 5 5m-5-5v5h5",
  send: "M12 19V5m0 0-6 6m6-6 6 6",
  spark: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6z",
};

export default function Home() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [documents, setDocuments] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, loading]);

  useEffect(() => {
    request("/documents")
      .then((data) => setDocuments((prev) => [...new Set([...data.documents, ...prev])]))
      .catch((err) => setMessages((prev) => [...prev, { role: "error", text: errorText(err) }]));
  }, []);

  const addMessage = (message: Message) => setMessages((prev) => [...prev, message]);

  async function uploadFile(file?: File) {
    if (!file || uploading) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      addMessage({ role: "error", text: "Only PDF files are supported." });
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await request("/upload", { method: "POST", body: form });
      setDocuments((prev) => [...new Set([...prev, file.name])]);
      setSelected(file.name);
      addMessage({ role: "system", text: data.message });
    } catch (err) {
      addMessage({ role: "error", text: `Upload failed. ${errorText(err)}` });
    } finally {
      setUploading(false);
    }
  }

  async function ask(text: string) {
    const q = text.trim();
    if (!q || loading) return;
    addMessage({ role: "user", text: q });
    setQuestion("");
    setLoading(true);
    try {
      const data = await request("/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, document: selected }),
      });
      addMessage({ role: "assistant", text: data.answer, sources: data.sources });
    } catch (err) {
      addMessage({ role: "error", text: errorText(err) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-b border-line bg-surface p-4 md:w-80 md:gap-6 md:border-r md:border-b-0 md:p-6">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-linear-to-br from-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/30">
            <Icon d={ICONS.spark} />
          </div>
          <div>
            <h1 className="font-semibold tracking-tight">DocuMind</h1>
            <p className="text-xs text-muted">Ask your PDFs anything</p>
          </div>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            uploadFile(e.dataTransfer.files[0]);
          }}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-3 md:flex-col text-center transition focus-within:ring-2 focus-within:ring-indigo-500 md:p-8 ${dragging ? "border-indigo-500 bg-indigo-500/10" : "border-line hover:border-indigo-400 hover:bg-indigo-500/5"
            }`}
        >
          {uploading ? (
            <span className="size-6 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          ) : (
            <Icon d={ICONS.upload} className="size-6 text-indigo-500" />
          )}
          <span className="text-sm font-medium">{uploading ? "Indexing your document…" : "Upload a PDF"}</span>
          <span className="hidden text-xs text-muted md:block">Drop it here or click to browse</span>
          <input
            type="file"
            accept=".pdf"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              uploadFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>

        {documents.length > 0 && (
          <div className="min-h-0 max-h-32 overflow-y-auto md:max-h-none">
            <h2 className="mb-2 text-xs font-medium tracking-wider text-muted uppercase">Search in</h2>
            <ul className="space-y-2">
              {[null, ...documents].map((name) => (
                <li key={name ?? ""}>
                  <button
                    type="button"
                    title={name ?? undefined}
                    aria-pressed={selected === name}
                    onClick={() => setSelected(name)}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition ${selected === name ? "border-indigo-500 bg-indigo-500/10" : "border-line hover:border-indigo-400"
                      }`}
                  >
                    <Icon d={ICONS.file} className="size-4 shrink-0 text-indigo-500" />
                    <span className="truncate">{name ?? "All documents"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4 py-6" aria-live="polite">
          {messages.length === 0 && !loading ? (
            <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center text-center">
              <h2 className="bg-linear-to-r from-indigo-500 to-fuchsia-500 bg-clip-text pb-1 text-3xl font-semibold tracking-tight text-transparent md:text-4xl">
                What would you like to know?
              </h2>
              <p className="mt-3 text-sm text-muted">Upload a PDF, then ask a question. Answers come with their sources.</p>
              <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => ask(s)}
                    className="cursor-pointer rounded-xl border border-line bg-surface p-4 text-left text-sm transition hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((m, i) =>
                m.role === "system" || m.role === "error" ? (
                  <p
                    key={i}
                    className={`message mx-auto w-fit max-w-full rounded-full px-4 py-1.5 text-center text-xs wrap-anywhere ${m.role === "error" ? "bg-red-500/10 text-red-600 dark:text-red-400" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      }`}
                  >
                    {m.text}
                  </p>
                ) : (
                  <div key={i} className={`message flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${m.role === "user"
                          ? "rounded-br-sm bg-linear-to-br from-indigo-600 to-violet-600 text-white"
                          : "rounded-bl-sm border border-line bg-surface shadow-sm"
                        }`}
                    >
                      <p className="whitespace-pre-wrap wrap-anywhere">{m.role === "assistant" ? withBold(m.text) : m.text}</p>
                      {!!m.sources?.length && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                          {[...new Set(m.sources.map(fileName))].filter(Boolean).map((source) => (
                            <span key={source} className="flex max-w-full items-center gap-1 rounded-md bg-indigo-500/10 px-2 py-1 text-xs text-indigo-600 dark:text-indigo-300">
                              <Icon d={ICONS.file} className="size-3 shrink-0" />
                              <span className="truncate">{source}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )}
              {loading && (
                <div role="status" aria-label="Thinking" className="flex w-fit gap-1.5 rounded-2xl rounded-bl-sm border border-line bg-surface px-4 py-4">
                  {[0, 150, 300].map((delay) => (
                    <span key={delay} style={{ animationDelay: `${delay}ms` }} className="size-2 animate-bounce rounded-full bg-indigo-500" />
                  ))}
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="px-4 pb-4"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-line bg-surface p-2 shadow-lg shadow-black/5 transition focus-within:border-indigo-500">
            <input
              className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about your PDF…"
              aria-label="Your question"
            />
            <button
              type="submit"
              aria-label="Send question"
              disabled={loading || !question.trim()}
              className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-default disabled:opacity-40"
            >
              <Icon d={ICONS.send} />
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
