"use client";

import Link from "next/link";
import Script from "next/script";
import { metaPixelSetup } from "@/lib/meta-pixel";
import { useEffect, useState } from "react";

export default function PaymentSuccessPage() {
  const [shopSlug, setShopSlug] = useState("");
  const [selectedPlan, setSelectedPlan] =
    useState("scheduling");

  const [trialEventId, setTrialEventId] = useState("");
  const [meteredAi, setMeteredAi] = useState(false);

  useEffect(() => {
    const storedShopSlug =
      sessionStorage.getItem(
        "chairtime_signup_shop_slug"
      ) || "";

    const storedPlan =
      sessionStorage.getItem(
        "chairtime_signup_plan"
      ) || "scheduling";

    setShopSlug(storedShopSlug);
    setSelectedPlan(storedPlan);
    setMeteredAi(sessionStorage.getItem("daytello_signup_metered_ai") === "true");
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    const sessionId = url.searchParams.get("session_id");
    if (!sessionId) return;

    const controller = new AbortController();
    fetch("/api/billing/verify-trial-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const { event_id: eventId } = await response.json();
        if (controller.signal.aborted || !/^[a-f0-9]{64}$/.test(eventId)) return;

        url.searchParams.delete("session_id");
        window.history.replaceState(window.history.state, "", url);
        setTrialEventId(eventId);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const isAiPlan =
    selectedPlan === "scheduling_ai";

  const aiMonthlyPrice = meteredAi ? "$98 per month" : "$198 per month";
  const monthlyPrice = isAiPlan ? aiMonthlyPrice : "$49 per month";

  const planName = isAiPlan
    ? "Business Management + AI Receptionist"
    : "Business Management";

  const setupHref = shopSlug
    ? `/${shopSlug}/onboarding`
    : "/login";

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        background:
          "linear-gradient(135deg, #f8fafc 0%, #eef2f7 100%)",
      }}
    >
      {trialEventId && (
        <Script id="daytello-meta-trial" strategy="afterInteractive">
          {`
            (function () {
              const eventId = ${JSON.stringify(trialEventId)};
              const storageKey = 'daytello-meta-trial:' + eventId;
              try {
                if (localStorage.getItem(storageKey)) return;
                localStorage.setItem(storageKey, '1');
              } catch {}
              ${metaPixelSetup}
              fbq('track', 'StartTrial', {}, { eventID: eventId });
            })();
          `}
        </Script>
      )}
      <section
        style={{
          width: "100%",
          maxWidth: "560px",
          padding: "40px",
          background: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: "20px",
          boxShadow:
            "0 20px 50px rgba(15, 23, 42, 0.1)",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "64px",
            height: "64px",
            margin: "0 auto 22px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
            background: "#ecfdf5",
            color: "#047857",
            fontSize: "32px",
            fontWeight: "800",
          }}
        >
          ✓
        </div>

        <h1
          style={{
            margin: "0",
            color: "#111827",
            fontSize: "32px",
            fontWeight: "800",
            letterSpacing: "-0.6px",
          }}
        >
          Your free trial has started
        </h1>

        <p
          style={{
            margin: "16px auto 0",
            maxWidth: "460px",
            color: "#4b5563",
            fontSize: "17px",
            lineHeight: "1.6",
          }}
        >
          Your card is securely on file and you will
          not be charged today. Your{" "}
          <strong>{planName}</strong> plan is free for
          30 days, then {monthlyPrice}.
          {isAiPlan && meteredAi && (
            <> Your paid plan includes 250 AI voice minutes per billing cycle,
            then $0.29 per additional minute.</>
          )}
        </p>

        <div
          style={{
            marginTop: "28px",
            padding: "18px",
            background: "#f9fafb",
            borderRadius: "12px",
            color: "#374151",
            fontSize: "15px",
            lineHeight: "1.6",
          }}
        >
          Next, finish setting up your business so
          customers can begin booking.
        </div>

        <Link
          href={setupHref}
          style={{
            display: "block",
            marginTop: "28px",
            padding: "14px 20px",
            color: "#ffffff",
            fontSize: "17px",
            fontWeight: "700",
            textDecoration: "none",
            background: "#111827",
            borderRadius: "10px",
          }}
        >
          Continue to Setup
        </Link>

        <p
          style={{
            margin: "18px 0 0",
            color: "#9ca3af",
            fontSize: "12px",
          }}
        >
          Look for “Welcome to DayTello” from welcome@updates.daytello.com. If it’s missing, check Spam or Junk and mark it as “Not spam.” You can continue setup here right away.
        </p>
      </section>
    </main>
  );
}
