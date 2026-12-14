import Link from "next/link";
import Script from "next/script";
import { metaPixelSetup } from "@/lib/meta-pixel";
import styles from "./plans.module.css";

export const metadata = {
  title: "DayTello Plans | Scheduling and AI Receptionist",
  description: "Compare DayTello scheduling and AI receptionist plans for your shop.",
};

export default function PlansPage() {
  return (
    <>
      <Script id="daytello-meta-pixel" strategy="afterInteractive">
        {`
${metaPixelSetup}
          fbq('track', 'PageView');
        `}
      </Script>
      <section className={styles.hero}>
        <h1>30-Day Free Trial</h1>
        <p>Let clients book while you work. Send automatic reminders and add an AI Receptionist to answer calls when you’re with a client.</p>
        <p className={styles.trialTerms}>Plans start at $49/month after your trial.</p>
      </section>
      <main className={styles.plans} aria-label="Compare DayTello plans">
        <section className={styles.card}>
          <h2>Business Management</h2>
          <div className={styles.price}>$49 <small>/ month</small></div>
          <p>Keep bookings, clients, and sales in one place.</p>
          <ul className={styles.features}>
            <li>Let clients book online anytime</li>
            <li>Manage appointments and staff in one calendar</li>
            <li>Send automatic text confirmations and reminders</li>
            <li>Sell services and packages, text payment links, and track remaining sessions</li>
          </ul>
          <Link href="/signup?plan=scheduling">Start my 30-day free trial</Link>
        </section>
        <section className={styles.card + " " + styles.ai}>
          <h2>Business Management + AI Receptionist</h2>
          <div className={styles.price}>$98 <small>/ month</small></div>
          <div className={styles.included}>250 AI minutes included every month</div>
          <p className={styles.terms}>29¢ per additional AI minute.</p>
          <ul className={styles.features}>
            <li>Everything in Business Management</li>
            <li>AI Receptionist answers calls and books appointments while you work</li>
            <li>AI Receptionist answers questions about services, hours, and pricing</li>
            <li>AI Receptionist transfers calls to your shop or takes a voicemail</li>
          </ul>
          <Link href="/signup?plan=scheduling_ai">Start my 30-day AI trial</Link>
        </section>
      </main>
    </>
  );
}
