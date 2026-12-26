"use client";

import { BadgeCheck, X } from "lucide-react";
import { useState } from "react";
import type { Answer } from "@/lib/ai/ask";
import { messageOf, send } from "./request";

interface Entry {
  question: string;
  answer?: Answer;
  error?: string;
}

export function AskPanel({
  id,
  aiLabel,
  saveNow,
  onClose,
}: {
  id: string;
  aiLabel: string;
  saveNow: () => Promise<boolean>;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(text: string | null) {
    setBusy(true);
    setQuestion("");
    const entry: Entry = { question: text ?? "Summarise this document" };
    setEntries((all) => [entry, ...all]);
    try {
      await saveNow(); // the server answers from the saved copy
      entry.answer = await send<Answer>(
        `/api/documents/${id}/ask`,
        "POST",
        text ? { question: text } : { summarise: true },
      );
    } catch (cause) {
      entry.error = messageOf(cause);
      if (text) setQuestion(text);
    }
    setEntries((all) => [{ ...entry }, ...all.slice(1)]);
    setBusy(false);
  }

  return (
    <aside className="ask" aria-label="Ask this document">
      <div className="dialog-head">
        <h2>Ask this document</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (question.trim() && !busy) void ask(question.trim());
        }}
      >
        <textarea
          aria-label="Your question"
          placeholder="What do you want to find?"
          rows={2}
          maxLength={500}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="ask-actions">
          <button type="button" className="button" disabled={busy} onClick={() => ask(null)}>
            Summarise
          </button>
          <button className="button primary" disabled={busy || !question.trim()}>
            Ask
          </button>
        </div>
      </form>

      <div className="answers" aria-live="polite">
        {entries.map((entry, index) => (
          <article key={entries.length - index}>
            <h3>{entry.question}</h3>
            {entry.error && <p className="error">{entry.error}</p>}
            {!entry.answer && !entry.error && <p className="muted thinking">Reading the document…</p>}
            {entry.answer && (
              <>
                <p>{entry.answer.answer}</p>
                {entry.answer.verified && (
                  <figure>
                    <blockquote>{entry.answer.quote}</blockquote>
                    <figcaption>
                      <BadgeCheck size={15} />
                      This quote is in the document
                    </figcaption>
                  </figure>
                )}
                {!entry.answer.verified && entry.question !== "Summarise this document" && (
                  <p className="muted small">No matching quote was found, so check this answer yourself.</p>
                )}
                {entry.answer.truncated && (
                  <p className="muted small">Only the first part of this long document was read.</p>
                )}
              </>
            )}
          </article>
        ))}
      </div>
      <p className="muted small ask-note">
        The AI can read this document but can&rsquo;t change or share it. The text is sent to {aiLabel}.
      </p>
    </aside>
  );
}
