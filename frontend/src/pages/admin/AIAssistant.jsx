import { useEffect, useRef, useState } from "react";
import { Sparkles, Send, ShieldCheck, Loader2, Bot, User } from "lucide-react";
import { api, errMsg } from "../../services/api";
import { toast } from "../../store/ui";
import { PageHeader } from "../../components/Page";

// A real query interface over the restaurant's own data. The backend maps each
// question to an allow-listed, tenant-scoped aggregation — the assistant never
// runs arbitrary SQL and can never read another restaurant's rows.
export default function AIAssistant() {
  const [suggestions, setSuggestions] = useState([]);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hi! I'm your business assistant. Ask me about revenue, profit, top products, inventory, customers or branches — I read only your restaurant's data.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    api
      .get("/ai/suggestions")
      .then((r) => setSuggestions(r.data.suggestions))
      .catch(() => {});
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const ask = async (q) => {
    const question = (q || input).trim();
    if (!question || busy) return;
    setMessages((m) => [...m, { role: "user", text: question }]);
    setInput("");
    setBusy(true);
    try {
      const { data } = await api.post("/ai/query", { question });
      setMessages((m) => [
        ...m,
        { role: "assistant", text: data.answer, meta: data },
      ]);
    } catch (e) {
      toast.error(errMsg(e));
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          text: "Sorry, I couldn't answer that. Try a different question.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="AI Business Assistant"
        subtitle="Natural-language answers from your live data."
        actions={
          <span className="badge bg-emerald-500/10 text-emerald-300">
            <ShieldCheck size={13} /> Tenant-scoped
          </span>
        }
      />

      <div className="card flex min-h-[520px] flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}
            >
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${m.role === "user" ? "bg-white/10" : "bg-brand-500/15 text-brand-300"}`}
              >
                {m.role === "user" ? <User size={15} /> : <Bot size={15} />}
              </span>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-brand-500 text-white" : "bg-white/5"}`}
              >
                <p>{m.text}</p>
                {m.meta?.data &&
                  Array.isArray(m.meta.data) &&
                  m.meta.data.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-white/10 pt-2 text-xs text-neutral-400">
                      {m.meta.data.slice(0, 6).map((row, j) => (
                        <div key={j} className="flex justify-between gap-3">
                          <span>
                            {row.name || row.product || `#${row.hour ?? j}`}
                          </span>
                          <span>
                            {row.revenue != null
                              ? `${row.qty ?? ""} · ${row.revenue}`
                              : (row.count ?? "")}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                {m.meta?.intent && (
                  <p className="mt-1 text-[10px] uppercase tracking-wide text-neutral-500">
                    intent: {m.meta.intent}
                  </p>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-sm text-neutral-500">
              <Loader2 size={15} className="animate-spin" /> Analysing your
              data…
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-white/10 p-3">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {suggestions.slice(0, 4).map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                className="rounded-full bg-white/5 px-3 py-1 text-[11px] text-neutral-300 hover:bg-white/10"
              >
                {s}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Sparkles
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-400"
              />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your business…"
                className="input pl-9"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="btn-primary px-4"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      </div>
      <p className="text-center text-xs text-neutral-500">
        The assistant only reads your restaurant's data via allow-listed
        queries. It cannot modify records.
      </p>
    </div>
  );
}
