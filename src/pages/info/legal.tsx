import { Link } from "react-router-dom";
import { InfoLayout, Prose } from "./InfoLayout";

const UPDATED = "21 December 2026";
const SUPPORT_EMAIL = "support@catchyourtable.in";

export function TermsPage() {
  return (
    <InfoLayout title="Terms of service" updated={UPDATED}>
      <Prose>
        <p>
          These terms govern your use of the Catch Your Table website and apps ("the platform"). By creating an account or making a booking you agree to
          them. If you don't agree, please don't use the platform.
        </p>
        <h2>1. What we are</h2>
        <p>
          Catch Your Table is a marketplace that connects players with independent sports venues and coaches. Venues and coaches are responsible for the
          facilities and services they provide. We provide the booking technology and process payments on their behalf through our payment partner.
        </p>
        <h2>2. Your account</h2>
        <ul>
          <li>You must be at least 18, or use the platform with the consent of a parent or guardian.</li>
          <li>Give accurate information and keep your password secret. You're responsible for activity on your account.</li>
          <li>We may suspend accounts that break these terms, misuse the platform or act fraudulently.</li>
        </ul>
        <h2>3. Bookings and payments</h2>
        <ul>
          <li>Prices are shown in Indian rupees and include any platform fee shown at checkout.</li>
          <li>A booking is confirmed only when payment succeeds and you receive a booking code.</li>
          <li>Slots are held for 10 minutes during checkout and released if payment isn't completed.</li>
          <li>
            Payments are processed by Razorpay. We don't store your card or bank details. Cancellations and refunds follow our{" "}
            <Link to="/refund-policy">cancellation and refund policy</Link>.
          </li>
        </ul>
        <h2>4. At the venue</h2>
        <p>
          Follow the venue's rules, arrive on time and show your booking code if asked. Venues may refuse entry for unsafe or abusive behaviour, in which
          case no refund is due. Play at your own risk; venues are responsible for the safety of their premises.
        </p>
        <h2>5. Venue owners and coaches</h2>
        <ul>
          <li>You must have the right to offer the venue or service you list, and keep your listing, prices and availability accurate.</li>
          <li>You must honour every confirmed booking. If you cancel, the player gets a full refund.</li>
          <li>You confirm that you own or have permission to use every photo and text you upload.</li>
          <li>Our commission is shown in your dashboard before it applies. Payouts are made to your verified bank account through our payment partner.</li>
        </ul>
        <h2>6. Reviews and content</h2>
        <p>
          Only players with a completed booking can review a venue. Reviews must be honest and must not contain abuse, personal data or advertising. We may
          remove content that breaks these rules.
        </p>
        <h2>7. Liability</h2>
        <p>
          To the extent the law allows, our total liability for any claim relating to a booking is limited to the amount you paid for that booking. We aren't
          liable for injuries, loss or damage at a venue, which remain the venue's responsibility.
        </p>
        <h2>8. Changes and law</h2>
        <p>
          We may update these terms and will show the new date at the top. These terms are governed by the laws of India, and courts in Pune, Maharashtra
          have jurisdiction.
        </p>
        <h2>9. Contact</h2>
        <p>
          Questions about these terms: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </Prose>
    </InfoLayout>
  );
}

export function PrivacyPage() {
  return (
    <InfoLayout title="Privacy policy" updated={UPDATED} intro="How we collect, use and protect your personal data, in line with India's Digital Personal Data Protection Act, 2023.">
      <Prose>
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account details:</strong> name, email, and optionally your mobile number and profile photo (from Google if you sign in with Google).
          </li>
          <li>
            <strong>Bookings:</strong> venues, dates, times and amounts of your bookings, and the games you host or join.
          </li>
          <li>
            <strong>Payments:</strong> payment status and references from Razorpay. We never receive your full card number, CVV or UPI PIN.
          </li>
          <li>
            <strong>Technical data:</strong> a secure session cookie to keep you signed in, and basic server logs for security.
          </li>
        </ul>
        <h2>Why we use it</h2>
        <ul>
          <li>To create your account, process bookings and payments, and send booking confirmations and receipts.</li>
          <li>To share the details a venue or coach needs to serve you (your name, mobile number and booking).</li>
          <li>To prevent fraud, keep the platform secure and meet legal obligations such as tax records.</li>
        </ul>
        <p>We don't sell your personal data, and we don't use it for third-party advertising.</p>
        <h2>Who we share it with</h2>
        <ul>
          <li>The venue or coach you book.</li>
          <li>Service providers who run parts of the platform for us: payment processing (Razorpay), hosting, database and email delivery.</li>
          <li>Authorities, when the law requires it.</li>
        </ul>
        <h2>How long we keep it</h2>
        <p>
          We keep your account while it's active. Booking and payment records are kept for as long as tax and accounting laws require (generally 8 years).
          Other data is deleted or anonymised when it's no longer needed.
        </p>
        <h2>Your rights</h2>
        <p>
          You can access, correct or delete your personal data, withdraw consent, and nominate someone to exercise these rights for you. Update your profile in{" "}
          <Link to="/account">Account settings</Link>, or email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we'll respond within 30 days. If
          you're not satisfied, you can complain to the Data Protection Board of India.
        </p>
        <h2>Security</h2>
        <p>
          Passwords are stored only as strong one-way hashes, all traffic is encrypted with HTTPS, and sessions use secure, HTTP-only cookies. If a breach ever
          affects your data, we'll tell you and the authorities as the law requires.
        </p>
        <h2>Cookies</h2>
        <p>We use one essential cookie to keep you signed in. We don't use advertising or tracking cookies.</p>
      </Prose>
    </InfoLayout>
  );
}

export function RefundPolicyPage() {
  return (
    <InfoLayout title="Cancellation & refund policy" updated={UPDATED}>
      <Prose>
        <h2>Cancelling as a player</h2>
        <ul>
          <li>
            Each venue sets a <strong>free cancellation window</strong> (for example, up to 24 hours before your slot). It's shown on the venue page and at
            checkout.
          </li>
          <li>
            Cancel inside the window from <Link to="/bookings">My bookings</Link> and you get a <strong>full refund</strong> of what you paid.
          </li>
          <li>Cancel after the window closes and the venue's late-cancellation rule applies, which may be a partial refund or no refund. This is shown before you pay.</li>
          <li>Bookings can't be cancelled after the slot has started. No-shows are not refunded.</li>
        </ul>
        <h2>If the venue cancels</h2>
        <p>If a venue cancels your booking for any reason (rain, maintenance, double use), you get a full refund, including any platform fee.</p>
        <h2>Failed or duplicate payments</h2>
        <p>
          If money left your account but no booking was confirmed, it is refunded automatically. If you don't see it within 7 working days, contact us with
          your payment reference.
        </p>
        <h2>How refunds are paid</h2>
        <p>
          Refunds go back to the original payment method. We start them immediately; banks usually credit them within 5–7 working days, and UPI is often
          faster.
        </p>
        <h2>Need help?</h2>
        <p>
          Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your booking code.
        </p>
      </Prose>
    </InfoLayout>
  );
}
