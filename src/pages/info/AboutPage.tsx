import { Link } from "react-router-dom";
import { InfoLayout, Prose } from "./InfoLayout";

export default function AboutPage() {
  return (
    <InfoLayout title="About Catch Your Table" intro="We make it effortless to get out and play.">
      <Prose>
        <p>
          Finding a free court used to mean phone calls, WhatsApp messages and waiting for someone to reply. Catch Your Table puts every slot at your local
          venues online, live, so you can see what's free and book it in seconds.
        </p>
        <h2>What we do</h2>
        <ul>
          <li>
            <strong>For players:</strong> search venues by sport, city and date, compare prices and reviews, book and pay securely, and find other players
            when your group is short.
          </li>
          <li>
            <strong>For venue owners:</strong> a free listing, online payments, a calendar that handles walk-ins and maintenance blocks, and clear earnings
            reports.
          </li>
          <li>
            <strong>For coaches:</strong> a profile that lets players nearby find you and request sessions.
          </li>
        </ul>
        <h2>Our promise</h2>
        <p>
          A slot you've paid for is yours. Our booking system makes it impossible for two people to hold the same court at the same time, and if a venue
          cancels on you, you get a full refund.
        </p>
        <p>
          Questions or ideas? <Link to="/contact">Get in touch</Link>.
        </p>
      </Prose>
    </InfoLayout>
  );
}
