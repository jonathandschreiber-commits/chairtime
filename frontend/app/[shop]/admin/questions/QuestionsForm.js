"use client";

import { useRef, useState } from "react";

export default function QuestionsForm({ shop }) {
  const [question, setQuestion] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [answer, setAnswer] = useState(null);
  const [sent, setSent] = useState(false);
  const [resolved, setResolved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const supportAttempt = useRef(null);

  async function submit(event) {
    event.preventDefault();
    const escalate = event.nativeEvent.submitter?.value === "support";
    if (busy || sent || question.trim().length < 8) return;

    setBusy(true);
    setError("");
    const payload = { shop_slug: shop, question: question.trim() };
    if (escalate) {
      const content = JSON.stringify([payload.question, followUp]);
      if (supportAttempt.current?.content !== content) {
        supportAttempt.current = { content, id: crypto.randomUUID() };
      }
      payload.request_id = supportAttempt.current.id;
      payload.follow_up = followUp;
    }

    try {
      const response = await fetch(`/api/account/questions${escalate ? "/escalate" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Please check your question and try again.");
      }
      if (escalate) setSent(data.sent === true);
      else setAnswer(data.answer);
    } catch (failure) {
      setError(failure.message || "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setQuestion("");
    setFollowUp("");
    setAnswer(null);
    setSent(false);
    setResolved(false);
    setError("");
    supportAttempt.current = null;
  }

  if (sent || resolved) {
    return (
      <div className="mt-6 space-y-4">
        <p role="status" className="rounded-xl bg-green-50 p-4 text-green-900">
          {sent ? "Your request was sent to DayTello Support. We’ll reply to your account email." : "Glad that helped."}
        </p>
        <button type="button" onClick={reset} className="font-semibold text-indigo-800">Ask another question</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label htmlFor="shop-question" className="block font-semibold text-gray-900">What can we help with?</label>
      <textarea id="shop-question" required minLength={8} maxLength={2000} rows={4}
        className="w-full rounded-xl border border-gray-300 p-3"
        disabled={busy} value={question} onChange={(event) => {
          setQuestion(event.target.value);
          setAnswer(null);
          setError("");
        }} />
      <button type="submit" value="answer" disabled={busy || question.trim().length < 8}
        className="rounded-xl bg-indigo-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
        Get an answer
      </button>
      {answer !== null && (
        <div role="status" className="space-y-3 rounded-xl bg-indigo-50 p-4 text-gray-900">
          <p className="whitespace-pre-line">{answer || "I couldn’t find a verified answer. You can send your question to DayTello Support."}</p>
          {answer && (
            <div className="flex flex-wrap items-center gap-3">
              <span>Did this answer your question?</span>
              <button type="button" disabled={busy} onClick={() => setResolved(true)}
                className="font-semibold text-indigo-800 underline">Yes, that helped</button>
            </div>
          )}
        </div>
      )}
      <div className="space-y-3 border-t border-gray-200 pt-4">
        <label htmlFor="support-details" className="block font-semibold text-gray-900">
          Anything else for Support? (optional)
        </label>
        <p id="support-details-help" className="text-sm text-gray-700">
          Is there something you wish DayTello could do? Tell us what you’re trying to accomplish and how it would help your shop.
        </p>
        <textarea id="support-details" aria-describedby="support-details-help" rows={3} maxLength={2000} disabled={busy}
          placeholder="Include what you tried and the error you saw. Leave out passwords and card details."
          value={followUp} onChange={(event) => setFollowUp(event.target.value)}
          className="w-full rounded-xl border border-gray-300 p-3" />
        <button type="submit" value="support" disabled={busy || question.trim().length < 8}
          className="rounded-xl border border-indigo-700 px-4 py-2 font-semibold text-indigo-800 disabled:opacity-50">
          Send to DayTello Support
        </button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      {busy && <p role="status" className="text-gray-700">Working…</p>}
    </form>
  );
}
