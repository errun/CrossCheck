"use client";

import { CheckCircle2, MessageSquare, X } from "lucide-react";
import { interactionEvent } from "@/lib/tool-events";
import { ContactEmail } from "@/components/ContactEmail";
import { usePathname } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { feedbackCategories, feedbackMessageLimit, type FeedbackCategory } from "@/lib/feedback";

const copy = {
  zh: {
    label: "用户反馈",
    intro: "告诉我们你想完成什么，以及哪里卡住了。",
    category: "反馈类型",
    message: "留言",
    placeholder: "例如：我想导出合规矩阵，点击下载后没有反应。",
    privacy: "请勿填写联系方式、招标文件原文或其他保密内容。",
    send: "提交反馈",
    sending: "正在提交…",
    success: "已收到反馈，谢谢你告诉我们。",
    close: "关闭",
    invalid: "请选择反馈类型，并填写 3–1000 字的留言。",
    limited: "短时间内提交次数过多，请稍后再试。",
    unavailable: "暂时无法提交，留言仍在这里，请稍后重试。",
  },
  en: {
    label: "Feedback",
    intro: "Tell us what you were trying to do and where you got stuck.",
    category: "Feedback type",
    message: "Message",
    placeholder: "For example: I clicked Download on the compliance matrix, but nothing happened.",
    privacy: "Leave out contact details, procurement documents, and other confidential information.",
    send: "Send feedback",
    sending: "Sending…",
    success: "Feedback received. Thank you for letting us know.",
    close: "Close",
    invalid: "Choose a feedback type and enter a message of 3–1000 characters.",
    limited: "Too many requests in a short time. Please try again later.",
    unavailable: "We couldn’t send your feedback. Your message is still here. Please try again.",
  },
};

export function FeedbackWidget() {
  const page = usePathname();
  const language = page === "/zh" || page.startsWith("/zh/") ? "zh" : "en";
  const text = copy[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const trigger = useRef<HTMLButtonElement>(null);
  const retry = useRef<{ id: string; payload: string }>();
  const [category, setCategory] = useState<FeedbackCategory | "">("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "received">("idle");
  const [error, setError] = useState("");

  function open() {
    if (state === "received") {
      setState("idle");
      setCategory("");
      setMessage("");
    }
    dialog.current?.showModal();
    interactionEvent("feedback_open", language);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "sending") return;

    const value = message.trim();
    if (!category || value.length < 3 || value.length > feedbackMessageLimit) {
      setError(text.invalid);
      return;
    }

    const form = new FormData(event.currentTarget);
    const website = String(form.get("website") ?? "");
    const payload = JSON.stringify({ category, message: value, page, language, website });
    if (retry.current?.payload !== payload) retry.current = { id: crypto.randomUUID(), payload };
    setError("");
    setState("sending");
    interactionEvent("feedback_submit", language);

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: retry.current.id, category, message: value, page, language, website }),
      });
      if (!response.ok) {
        interactionEvent("feedback_failure", language);
        setError(response.status === 429 ? text.limited : response.status === 400 ? text.invalid : text.unavailable);
        setState("idle");
        return;
      }
      retry.current = undefined;
      setState("received");
      interactionEvent("feedback_success", language);
    } catch {
      interactionEvent("feedback_failure", language);
      setError(text.unavailable);
      setState("idle");
    }
  }

  if (page.startsWith("/admin/")) return null;

  return (
    <>
      <div className="flex justify-end px-4 pt-3 sm:h-0 sm:p-0">
        <Button ref={trigger} type="button" onClick={open} disabled={!ready}
          className="disabled:invisible h-9 gap-2 rounded-full bg-slate-900 px-4 text-white hover:bg-slate-700 sm:fixed sm:bottom-6 sm:right-6 sm:z-40 sm:h-10 sm:shadow-lg">
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          {text.label}
        </Button>
      </div>
      <dialog ref={dialog} onClose={() => trigger.current?.focus()} aria-labelledby="rfpai-feedback-title"
        data-clarity-mask="true"
        className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
        <div className="border-b border-slate-100 px-5 pb-4 pt-5 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id="rfpai-feedback-title" className="text-xl font-semibold tracking-tight">{text.label}</h2>
            <Button type="button" variant="ghost" size="icon" onClick={() => dialog.current?.close()}
              aria-label={text.close} className="-mr-1 -mt-1 h-9 w-9 rounded-full text-slate-600">
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          {state !== "received" && <p className="mt-1 text-sm leading-6 text-slate-600">{text.intro}</p>}
          <p className="mt-1 text-sm leading-6 text-slate-600"><ContactEmail zh={language === "zh"} /></p>
        </div>
        {state === "received" ? (
          <div className="space-y-5 px-5 py-6 sm:px-6">
            <p role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" /> {text.success}
            </p>
            <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>{text.close}</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-5 px-5 py-6 sm:px-6">
            <fieldset disabled={state === "sending"}>
              <legend className="mb-2 text-sm font-semibold">{text.category}</legend>
              <div className="grid grid-cols-1 gap-2 min-[390px]:grid-cols-3">
                {feedbackCategories.map(option => (
                  <label key={option.value} className="flex cursor-pointer items-center rounded-lg border border-slate-200 px-2.5 py-2 text-sm leading-5 text-slate-700 has-[:checked]:border-blue-500 has-[:checked]:bg-blue-50 has-[:checked]:text-blue-950">
                    <input type="radio" name="category" required value={option.value} checked={category === option.value}
                      onChange={() => setCategory(option.value)} className="mr-2 shrink-0 accent-blue-700" />
                    {option[language]}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="rfpai-feedback-message" className="mb-2 block text-sm font-semibold">{text.message}</label>
              <textarea id="rfpai-feedback-message" required minLength={3} maxLength={feedbackMessageLimit} rows={4}
                value={message} onChange={event => setMessage(event.target.value)} disabled={state === "sending"}
                placeholder={text.placeholder} aria-describedby="rfpai-feedback-privacy"
                className="w-full resize-y rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-base leading-6 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 sm:text-sm" />
              <p id="rfpai-feedback-privacy" className="mt-1.5 text-xs leading-5 text-slate-600">{text.privacy}</p>
            </div>
            <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm leading-6 text-red-800">{error}</p>}
            <div className="flex justify-end">
              <Button type="submit" disabled={state === "sending"} className="w-full bg-blue-700 text-white hover:bg-blue-800 sm:w-auto">
                {state === "sending" ? text.sending : text.send}
              </Button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
