"use client";

import { interactionEvent } from "@/lib/tool-events";
import { useState } from "react";
import clauses from "./practice-clauses.json";

// Evidence is fictional and independent of the user's upload and any AI output.
const examples = [
  ["Appendix A lists each item, quantity, unit price and line total.", "Supported", "The itemized schedule is present. Check the total separately."],
  ["The price schedule totals $120,000. The signed offer states $130,000.", "Needs clarification", "Both totals are under the cap, but they disagree. Confirm the binding price before sign-off."],
  ["The delivery plan commits to 45 days after contract signing.", "Gap", "The plan exceeds the 30-day limit by 15 days."],
  ["The warranty certificate covers 36 months.", "Supported", "The certificate meets the stated minimum."],
  ["The support schedule guarantees a first response within 90 minutes.", "Supported", "Ninety minutes is within the two-hour response window."],
  ["The support schedule gives no deadline for a resolution plan.", "Needs clarification", "A first response does not establish a deadline for the plan. Request a written commitment."],
];
const choices = ["Supported", "Gap", "Needs clarification"];

export function MatrixPractice() {
  const [active, setActive] = useState(0);
  const [reviews, setReviews] = useState<string[]>(() => clauses.map(() => ""));
  const [failed, setFailed] = useState(false);
  const row = clauses[active];
  const [evidence, suggested, reason] = examples[active];
  const count = reviews.filter(Boolean).length;

  async function download() {
    setFailed(false);
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.utils.book_new();
      const sheet = XLSX.utils.aoa_to_sheet([
        ["ID", "Clause", "Word paragraph", "Full original clause", "Obligation", "Fictional evidence", "Your review", "Suggested review", "Reason"],
        ...clauses.map((c, i) => [c.id, c.clause, c.paragraph, c.source, c.task, examples[i][0], reviews[i] || "Pending review", examples[i][1], examples[i][2]]),
      ]);
      sheet["!cols"] = [12, 10, 18, 64, 46, 52, 24, 24, 60].map(wch => ({ wch }));
      sheet["!autofilter"] = { ref: "A1:I7" };
      XLSX.utils.book_append_sheet(book, sheet, "Fictional RFP");
      XLSX.writeFile(book, "RFPAI-practice.xlsx");
      interactionEvent("matrix_demo_export", "en");
    } catch {
      setFailed(true);
      interactionEvent("matrix_demo_export_failure", "en");
    }
  }

  return (
    <details onToggle={e => { if (e.currentTarget.open) interactionEvent("matrix_demo_open", "en"); }} className="mx-auto w-full max-w-2xl rounded-2xl border border-blue-200 bg-white text-left text-slate-900 shadow-sm">
      <summary className="cursor-pointer rounded-2xl px-5 py-4 font-semibold text-blue-800 hover:bg-blue-50">
        Try a sample RFP · No upload needed
      </summary>
      <div className="space-y-5 border-t border-blue-100 p-5 sm:p-6">
        <div>
          <div className="flex justify-between gap-3 text-sm font-semibold">
            <span>Review a fictional bid</span>
            <span aria-live="polite" className="text-blue-800">{count} of 6 reviewed</span>
          </div>
          <div className="mt-3 grid grid-cols-6 gap-1.5">
            {clauses.map((c, i) => (
              <button type="button" key={c.id} aria-pressed={i === active}
                aria-label={c.id + " " + (reviews[i] || "Pending review")} onClick={() => setActive(i)}
                className={`min-h-11 rounded-lg text-sm font-semibold ${active === i ? "bg-blue-700 text-white" : reviews[i] ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-700 hover:bg-blue-100"}`}>
                {i + 1}{reviews[i] ? " ✓" : ""}
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite">
          <p className="text-xs font-bold uppercase tracking-wide text-blue-800">Clause {row.clause} · Paragraph {row.paragraph}</p>
          <h3 className="mt-1 text-lg font-semibold leading-6">{row.task}</h3>
          <blockquote className="mt-2 border-l-2 border-blue-300 pl-3 text-sm leading-6 text-slate-600">{row.source}</blockquote>
          <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6">
            <p className="font-semibold">Bid evidence</p>
            <p>{evidence}</p>
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Does the evidence support this requirement?</legend>
          <div className="flex flex-wrap gap-2">
            {choices.map(option => (
              <button type="button" key={option} aria-pressed={reviews[active] === option}
                onClick={() => {
                  if (count === 0) interactionEvent("matrix_demo_start", "en");
                  if (!reviews[active] && count + 1 === clauses.length) interactionEvent("matrix_demo_complete", "en");
                  setReviews(old => old.map((v, i) => active === i ? option : v));
                }}
                className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-medium hover:border-blue-600 aria-pressed:border-blue-700 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">
                {option}
              </button>
            ))}
          </div>
        </fieldset>
        <div role="status">
          {reviews[active] && <div className="rounded-lg bg-blue-50 p-4 text-sm leading-6 text-blue-950">
            <p className="font-semibold">Suggested review · {suggested}</p>
            <p>{reason}</p>
          </div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <button type="button" onClick={download} className="min-h-11 text-sm font-semibold text-blue-800 underline underline-offset-4">Download Excel</button>
          {count < clauses.length && <button type="button" onClick={() => {
            const next = reviews.findIndex((v, i) => i > active && !v);
            setActive(next === -1 ? reviews.findIndex(v => !v) : next);
          }} disabled={!reviews[active]} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">
            Next item →
          </button>}
        </div>
        {failed && <p role="alert" className="text-sm text-red-700">The workbook could not be downloaded. Please try again.</p>}
        <p className="text-xs leading-5 text-slate-600">Practice only. Reloading clears your choices. Export to keep a copy with the suggested answers.</p>
      </div>
    </details>
  );
}
