"use client";

import { ShopMessage, useShopLanguage, useShopMessages } from "../components/ShopLanguage";
import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./signup.module.css";

function normalizeSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function SignupPage() {
  const t = useShopMessages();
  const language = useShopLanguage();
  const [businessName, setBusinessName] = useState("");
  const [shopSlug, setShopSlug] = useState("");
  const [shopSlugEdited, setShopSlugEdited] = useState(false);
  const [businessType, setBusinessType] =
    useState("service_business");
  const [phone, setPhone] = useState("");

  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [selectedPlan, setSelectedPlan] =
    useState("scheduling");
  const [showAiPlanOnly, setShowAiPlanOnly] = useState(false);

  useEffect(() => {
    const plan = new URLSearchParams(window.location.search).get("plan");
    if (plan === "scheduling" || plan === "scheduling_ai") {
      setSelectedPlan(plan);
      setShowAiPlanOnly(plan === "scheduling_ai");
    }
  }, []);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [meteredAiAvailable, setMeteredAiAvailable] = useState(false);
  const [trialAiOverages, setTrialAiOverages] = useState(false);
  const aiCheckoutPending = selectedPlan === "scheduling_ai" && !meteredAiAvailable;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/billing/create-checkout-session", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => response.ok ? response.json() : null)
      .then((status) => {
        setMeteredAiAvailable(status?.metered_ai === true);
        setTrialAiOverages(status?.trial_ai_overages === true);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (aiCheckoutPending) return;

    if (loading) {
      return;
    }

    const cleanBusinessName = businessName.trim();
    const cleanShopSlug = normalizeSlug(
      shopSlug || cleanBusinessName
    );
    const cleanOwnerName = ownerName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (!cleanBusinessName) {
      setError("Please enter your business name.");
      return;
    }

    if (!cleanShopSlug) {
      setError("Please choose a valid booking page URL.");
      return;
    }

    if (!cleanOwnerName) {
      setError("Please enter your name.");
      return;
    }

    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (password.length < 8) {
      setError(
        "Your password must be at least 8 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const signupResponse = await fetch(
        "/api/auth/signup",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            business_name: cleanBusinessName,
            slug: cleanShopSlug,
            business_type: businessType,
            phone: cleanPhone || null,
            timezone:
              Intl.DateTimeFormat()
                .resolvedOptions()
                .timeZone ||
              "America/New_York",
            owner_name: cleanOwnerName,
            email: cleanEmail,
            password,
          }),
        }
      );

      let signupData = {};

      try {
        signupData =
          await signupResponse.json();
      } catch {
        signupData = {};
      }

      if (!signupResponse.ok) {
        throw new Error(
          signupData.detail ||
            signupData.error ||
            "Unable to create your account."
        );
      }

      const shopSlug =
        signupData?.shop?.slug ||
        signupData?.user?.shop_slug;

      if (!shopSlug) {
        throw new Error(
          "Your account was created, but DayTello could not identify your business."
        );
      }

      /*
       * Stripe must accept the owner's payment
       * method and create the trial subscription
       * before the owner proceeds to setup.
       */
      const checkoutResponse = await fetch(
        "/api/billing/create-checkout-session",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            plan: selectedPlan,
            language,
            metered_ai: selectedPlan === "scheduling_ai",
          }),
        }
      );

      let checkoutData = {};

      try {
        checkoutData =
          await checkoutResponse.json();
      } catch {
        checkoutData = {};
      }

      if (!checkoutResponse.ok) {
        throw new Error(
          checkoutData.detail ||
            checkoutData.error ||
            "Your account was created, but we could not open the secure payment page. Please sign in and try again."
        );
      }

      const checkoutUrl =
        checkoutData.checkout_url ||
        checkoutData.url;

      if (!checkoutUrl) {
        throw new Error(
          "Your account was created, but Stripe did not return the secure payment page."
        );
      }

      sessionStorage.setItem(
        "chairtime_signup_shop_slug",
        shopSlug
      );
      sessionStorage.setItem(
        "chairtime_signup_plan",
        selectedPlan
      );

      sessionStorage.setItem(
        "daytello_signup_metered_ai",
        String(checkoutData.metered_ai === true)
      );

      window.location.href = checkoutUrl;
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to create your account. Please try again."
      );

      setLoading(false);
    }
  }

  const businessFeatures = [
    "Online booking 24/7",
    "Daily schedule and calendar",
    "Customer records and history",
    "Text confirmations and reminders",
    "Staff schedules and availability",
    "Services, pricing and appointment times",
    "Customer notes",
    "Easy appointment changes and cancellations",
    "Optional card-on-file to reduce no-shows",
  ];

  const aiFeatures = [
    "Answers calls when you're busy",
    "Answers calls when you're closed",
    "Books appointments directly into your schedule",
    "Text confirmations and reminders",
    "Answers common scheduling questions",
    "Helps turn missed calls into appointments",
    "Keep your existing business phone number",
  ];

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link href="/" className={styles.backLink}>
          <ShopMessage>← Back to DayTello</ShopMessage>
        </Link>

        <section className={styles.card}>
          <div className={styles.brand}>
            <h1 className={styles.brandName}>
              {showAiPlanOnly
                ? t("Business Management + AI Receptionist")
                : t("Start your free month")}
            </h1>

            <p className={styles.brandText}>
              {t("Tell us about your business, choose the plan that works best for you, and start your first 30 days free.")}
            </p>
          </div>

          <div
            className={styles.trial}
            style={{
              background:
                "linear-gradient(135deg, #fff7ed 0%, #fef3c7 100%)",
              border: "2px solid #f59e0b",
              borderRadius: "16px",
              padding: "18px 20px",
              color: "#78350f",
              boxShadow:
                "0 4px 14px rgba(245, 158, 11, 0.14)",
            }}
          >
            <div
              style={{
                fontSize: "17px",
                fontWeight: "900",
                color: "#b45309",
                marginBottom: "6px",
              }}
            >
              {t("YOUR FIRST 30 DAYS ARE FREE — $0 TODAY")}
            </div>

            <div
              style={{
                fontWeight: "700",
                lineHeight: "1.55",
              }}
            >
              {t("A credit card is required to start your free trial. You will not be charged today. Your selected plan begins billing after your 30-day trial unless you cancel.")}
              {trialAiOverages && (
                <p style={{ fontSize: "0.875em", margin: "0.65rem 0 0" }}>
                  {t("If you select the AI Receptionist, the first 250 minutes of your 30-day trial are free. Each additional minute costs 29¢. Overage charges are billed when your trial ends or your cancellation takes effect, whichever comes first.")}
                </p>
              )}
            </div>
          </div>

          <form
            className={styles.form}
            onSubmit={handleSubmit}
          >
            {error ? (
              <p
                className={styles.error}
                role="alert"
              >
                {error}
              </p>
            ) : null}

            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                <ShopMessage>Your business</ShopMessage>
              </h2>

              <div className={styles.grid}>
                <div className={styles.fullWidth}>
                  <div className={styles.field}>
                    <label
                      className={styles.label}
                      htmlFor="businessName"
                    >
                      <ShopMessage>Business Name</ShopMessage>
                    </label>

                    <p
                      style={{
                        margin: "-2px 0 7px",
                        color: "#64748b",
                        fontSize: "13px",
                        lineHeight: "1.4",
                      }}
                    >
                      {t("Enter it exactly as you want customers to see it.")}
                    </p>

                    <input
                      id="businessName"
                      className={styles.input}
                      type="text"
                      autoComplete="organization"
                      value={businessName}
                      onChange={(event) => {
                        const nextBusinessName =
                          event.target.value;

                        setBusinessName(
                          nextBusinessName
                        );

                        if (!shopSlugEdited) {
                          setShopSlug(
                            normalizeSlug(
                              nextBusinessName
                            )
                          );
                        }
                      }}
                      placeholder="Mike's Barbershop"
                      disabled={loading}
                      required
                      autoFocus
                    />

                    <div
                      style={{
                        marginTop: "10px",
                        padding: "12px 14px",
                        borderRadius: "12px",
                        background: "#f8fafc",
                        border: "1px solid #cbd5e1",
                      }}
                    >
                      <div
                        style={{
                          color: "#475569",
                          fontSize: "13px",
                          fontWeight: "800",
                          marginBottom: "6px",
                        }}
                      >
                        <ShopMessage>Your booking page</ShopMessage>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "2px",
                          color: "#0f172a",
                          fontSize: "15px",
                          fontWeight: "800",
                        }}
                      >
                        <span>daytello.com/</span>

                        <input
                          aria-label="Booking page URL"
                          type="text"
                          value={shopSlug}
                          onChange={(event) => {
                            setShopSlugEdited(true);
                            setShopSlug(
                              normalizeSlug(
                                event.target.value
                              )
                            );
                          }}
                          onBlur={() => {
                            if (!shopSlug) {
                              setShopSlugEdited(false);
                              setShopSlug(
                                normalizeSlug(
                                  businessName
                                )
                              );
                            }
                          }}
                          placeholder="your-business-name"
                          disabled={loading}
                          style={{
                            minWidth: "180px",
                            flex: "1 1 180px",
                            border: "0",
                            borderBottom:
                              "1px dashed #94a3b8",
                            outline: "none",
                            background: "transparent",
                            color: "#4f46e5",
                            font: "inherit",
                            fontWeight: "900",
                            padding: "2px 0",
                          }}
                        />
                      </div>

                      <p
                        style={{
                          margin: "7px 0 0",
                          color: "#64748b",
                          fontSize: "12px",
                          lineHeight: "1.4",
                        }}
                      >
                        {t("This updates automatically from your business name. You can change the URL above if you prefer something different.")}
                      </p>
                    </div>
                  </div>
                </div>

                <div className={styles.field}>
                  <label
                    className={styles.label}
                    htmlFor="businessType"
                  >
                    {t("Business Type")}
                  </label>

                  <select
                    id="businessType"
                    className={styles.select}
                    value={businessType}
                    onChange={(event) =>
                      setBusinessType(
                        event.target.value
                      )
                    }
                    disabled={loading}
                  >
                    <option value="service_business">
                      {t("Other Service Business")}
                    </option>

                    <option value="barbershop">
                      {t("Barbershop")}
                    </option>

                    <option value="hair_salon">
                      {t("Hair Salon")}
                    </option>

                    <option value="nail_salon">
                      {t("Nail Salon")}
                    </option>

                    <option value="massage">
                      {t("Massage / Wellness")}
                    </option>

                    <option value="trainer">
                      {t("Personal Training / Fitness")}
                    </option>
                  </select>
                </div>

                <div className={styles.field}>
                  <label
                    className={styles.label}
                    htmlFor="phone"
                  >
                    {t("Business Phone")}
                  </label>

                  <input
                    id="phone"
                    className={styles.input}
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(event) =>
                      setPhone(event.target.value)
                    }
                    placeholder="240-555-1234"
                    disabled={loading}
                  />
                </div>
              </div>
            </section>

            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                <ShopMessage>Your account</ShopMessage>
              </h2>

              <div className={styles.grid}>
                <div className={styles.fullWidth}>
                  <div className={styles.field}>
                    <label
                      className={styles.label}
                      htmlFor="ownerName"
                    >
                      <ShopMessage>Your Name</ShopMessage>
                    </label>

                    <input
                      id="ownerName"
                      className={styles.input}
                      type="text"
                      autoComplete="name"
                      value={ownerName}
                      onChange={(event) =>
                        setOwnerName(
                          event.target.value
                        )
                      }
                      placeholder="Mike Smith"
                      disabled={loading}
                      required
                    />
                  </div>
                </div>

                <div className={styles.fullWidth}>
                  <div className={styles.field}>
                    <label
                      className={styles.label}
                      htmlFor="email"
                    >
                      <ShopMessage>Email</ShopMessage>
                    </label>

                    <input
                      id="email"
                      className={styles.input}
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      autoCapitalize="none"
                      spellCheck="false"
                      value={email}
                      onChange={(event) =>
                        setEmail(
                          event.target.value
                        )
                      }
                      placeholder="you@example.com"
                      disabled={loading}
                      required
                    />
                  </div>
                </div>

                <div className={styles.field}>
                  <label
                    className={styles.label}

                    htmlFor="password"
                  >
                    <ShopMessage>Password</ShopMessage>
                  </label>

                  <input
                    id="password"
                    className={styles.input}
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) =>
                      setPassword(
                        event.target.value
                      )
                    }
                    placeholder={t("At least 8 characters")}
                    disabled={loading}
                    required
                  />
                </div>

                <div className={styles.field}>
                  <label
                    className={styles.label}
                    htmlFor="confirmPassword"
                  >
                    <ShopMessage>Confirm Password</ShopMessage>
                  </label>

                  <input
                    id="confirmPassword"
                    className={styles.input}
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) =>
                      setConfirmPassword(
                        event.target.value
                      )
                    }
                    placeholder={t("Enter password again")}
                    disabled={loading}
                    required
                  />
                </div>
              </div>
            </section>

            <section className={styles.section}>
              <div
                style={{
                  marginBottom: "16px",
                }}
              >
                <h2 className={styles.sectionTitle}>
                  {showAiPlanOnly
                    ? t("Business Management + AI Receptionist")
                    : t("Choose your plan")}
                </h2>

                <p
                  style={{
                    color: "#64748b",
                    fontSize: "14px",
                    lineHeight: "1.5",
                    marginTop: "5px",
                  }}
                >
                  {showAiPlanOnly ? (
                    <button
                      type="button"
                      className={styles.backLink}
                      onClick={() => setShowAiPlanOnly(false)}
                      disabled={loading}
                    >
                      {t("Choose your plan")}
                    </button>
                  ) : t("Both plans include your first 30 days free. Choose what works best for your business.")}
                </p>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(260px, 1fr))",
                  gap: "16px",
                  alignItems: "stretch",
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPlan("scheduling")
                  }
                  disabled={loading}
                  style={{
                    display: showAiPlanOnly ? "none" : undefined,
                    textAlign: "left",
                    padding: "20px",
                    borderRadius: "18px",
                    border:
                      selectedPlan === "scheduling"
                        ? "3px solid #4f46e5"
                        : "2px solid #cbd5e1",
                    background:
                      selectedPlan === "scheduling"
                        ? "#eef2ff"
                        : "#ffffff",
                    cursor: loading
                      ? "default"
                      : "pointer",
                    boxShadow:
                      selectedPlan === "scheduling"
                        ? "0 5px 18px rgba(79,70,229,0.12)"
                        : "none",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent:
                        "space-between",
                      alignItems: "flex-start",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: "21px",
                          fontWeight: "900",
                          color: "#0f172a",
                        }}
                      >
                        {t("Business Management")}
                      </div>

                      <div
                        style={{
                          marginTop: "4px",
                          fontSize: "20px",
                          fontWeight: "900",
                          color: "#4f46e5",
                        }}
                      >
                        {t("$49/month")}
                      </div>
                    </div>

                    <div
                      style={{
                        width: "22px",
                        height: "22px",
                        borderRadius: "50%",
                        border:
                          selectedPlan ===
                          "scheduling"
                            ? "6px solid #4f46e5"
                            : "2px solid #94a3b8",
                        background: "#ffffff",
                        flexShrink: 0,
                      }}
                    />
                  </div>

                  <p
                    style={{
                      marginTop: "14px",
                      marginBottom: "14px",
                      color: "#475569",
                      fontWeight: "700",
                      lineHeight: "1.5",
                    }}
                  >
                    {t("Everything you need to manage your appointments and customers.")}
                  </p>

                  <div
                    style={{
                      display: "grid",
                      gap: "8px",
                    }}
                  >
                    {businessFeatures.map(
                      (feature) => (
                        <div
                          key={feature}
                          style={{
                            display: "flex",
                            gap: "8px",
                            color: "#334155",
                            fontSize: "14px",
                            lineHeight: "1.4",
                          }}
                        >
                          <span
                            style={{
                              color: "#16a34a",
                              fontWeight: "900",
                            }}
                          >
                            ✓
                          </span>

                          <span>{t(feature)}</span>
                        </div>
                      )
                    )}
                  </div>

                  <div
                    style={{
                      marginTop: "18px",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background: "#ffffff",
                      color: "#3730a3",
                      fontWeight: "800",
                      fontSize: "13px",
                    }}
                  >
                    {t("Your first 30 days are free.")}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedPlan(
                      "scheduling_ai"
                    )
                  }
                  disabled={loading}
                  style={{
                    textAlign: "left",
                    padding: "20px",
                    borderRadius: "18px",
                    border:
                      selectedPlan ===
                      "scheduling_ai"
                        ? "3px solid #7c3aed"
                        : "2px solid #c4b5fd",
                    background:
                      selectedPlan ===
                      "scheduling_ai"
                        ? "#f5f3ff"
                        : "#fafaff",
                    cursor: loading
                      ? "default"
                      : "pointer",
                    boxShadow:
                      selectedPlan ===
                      "scheduling_ai"
                        ? "0 5px 18px rgba(124,58,237,0.14)"
                        : "none",
                  }}
                >
                  <div
                    style={{
                      display: "inline-block",
                      marginBottom: "12px",
                      padding: "6px 10px",
                      borderRadius: "999px",
                      background: "#7c3aed",
                      color: "#ffffff",
                      fontSize: "12px",
                      fontWeight: "900",
                    }}
                  >
                    {t("NEVER MISS A CALL")}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent:
                        "space-between",
                      alignItems: "flex-start",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: "21px",
                          fontWeight: "900",
                          color: "#0f172a",
                        }}
                      >
                        {t("Business Management")}
                        <br />
                        {t("+ AI Receptionist")}
                      </div>

                      <div
                        style={{
                          marginTop: "4px",
                          fontSize: "20px",
                          fontWeight: "900",
                          color: "#7c3aed",
                        }}
                      >
                        {t("$98/month")}
                      </div>

                      <div
                        style={{
                          marginTop: "7px",
                          color: "#5b21b6",
                          fontSize: "15px",
                          fontWeight: "900",
                          lineHeight: "1.35",
                        }}
                      >
                        {t("Includes Business Management AND:")}
                      </div>
                    </div>

                    <div
                      style={{
                        width: "22px",
                        height: "22px",
                        borderRadius: "50%",
                        border:
                          selectedPlan ===
                          "scheduling_ai"
                            ? "6px solid #7c3aed"
                            : "2px solid #94a3b8",
                        background: "#ffffff",
                        flexShrink: 0,
                      }}
                    />
                  </div>

                  <div
                    style={{
                      marginTop: "14px",
                      marginBottom: "14px",
                      padding: "12px",
                      borderRadius: "12px",
                      background: "#ede9fe",
                      color: "#5b21b6",
                      fontWeight: "900",
                      lineHeight: "1.45",
                    }}
                  >
                    <div>{t("250 AI receptionist minutes included each billing month.")}</div>
                    <div style={{ marginTop: "4px", fontSize: "13px" }}>
                      <ul style={{ margin: 0, paddingLeft: "18px", listStyleType: "disc", fontWeight: 400 }}>
                        <li>{t("Each additional AI minute is 29¢.")}</li>
                      </ul>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gap: "8px",
                    }}
                  >
                    {aiFeatures.map((feature) => (
                      <div
                        key={feature}
                        style={{
                          display: "flex",
                          gap: "8px",
                          color: "#334155",
                          fontSize: "14px",
                          lineHeight: "1.4",
                        }}
                      >
                        <span
                          style={{
                            color: "#7c3aed",
                            fontWeight: "900",
                          }}
                        >
                          ✓
                        </span>

                        <span>{t(feature)}</span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      marginTop: "18px",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background: "#ffffff",
                      color: "#5b21b6",
                      fontWeight: "800",
                      fontSize: "13px",
                    }}
                  >
                    {t("Your first 30 days are free.")}
                  </div>
                </button>
              </div>
            </section>

            <div
              style={{
                background: "#eef2ff",
                border: "1px solid #c7d2fe",
                borderRadius: "14px",
                padding: "16px",
                marginBottom: "16px",
                color: "#3730a3",
                fontSize: "14px",
                lineHeight: "1.55",
                fontWeight: "650",
              }}
            >
              <strong>
                {t("Next: secure card setup with Stripe.")}
              </strong>
              <br />
              {t("A credit card is required to start your free trial. You will not be charged today. Your selected plan begins billing after your 30-day trial unless you cancel.")}
              {trialAiOverages && (
                <p style={{ fontSize: "0.875em", margin: "0.65rem 0 0.9rem" }}>
                  {t("If you select the AI Receptionist, the first 250 minutes of your 30-day trial are free. Each additional minute costs 29¢. Overage charges are billed when your trial ends or your cancellation takes effect, whichever comes first.")}
                </p>
              )}
              {!trialAiOverages && <><br /><br /></>}
              <strong>{t(selectedPlan === "scheduling_ai"
                ? "After 30 days, your selected plan will be $98 per month plus any additional AI minutes unless you cancel."
                : "After 30 days, your selected plan will be $49 per month unless you cancel."
              )}</strong>
            </div>

            <button
              className={styles.button}
              type="submit"
              disabled={loading || aiCheckoutPending}
            >
              {aiCheckoutPending
                ? t("AI Receptionist Checkout Temporarily Unavailable")
                : loading
                  ? t("Opening Secure Checkout...")
                  : t("Create Account & Start Free Trial")}
            </button>
          </form>

          <p className={styles.footer}>
            {t("Already have a DayTello account?")}{" "}
            <Link
              href="/login"
              className={styles.loginLink}
            >
              {t("Sign in")}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
