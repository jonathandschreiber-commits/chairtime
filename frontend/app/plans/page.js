import Link from "next/link";
import Script from "next/script";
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
          !function(f,b,e,v,n,t,s) {
            if(f.fbq)return;
            n=f.fbq=function(){n.callMethod?
              n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;
            n.push=n;
            n.loaded=!0;
            n.version='2.0';
            n.queue=[];
            t=b.createElement(e);
            t.async=!0;
            t.src=v;
            s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s);
          }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '1673469827486937');
          fbq('track', 'PageView');
        `}
      </Script>
      <section className={styles.hero}>
        <h1>Let clients book while you work.</h1>
        <p>Fill your calendar, send reminders, and capture more sales. Add an AI receptionist to answer calls when you’re with a client.</p>
        <span className={styles.trial}>30-day free trial · Plans from $49/month</span>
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
          <Link href="/signup?plan=scheduling">Start my free trial</Link>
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
          <Link href="/signup?plan=scheduling_ai">Start my AI trial</Link>
        </section>
      </main>
    </>
  );
}
