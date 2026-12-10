import { LegalPage, LEGAL } from '@/components/LegalPage';

export const metadata = { title: 'Terms of Service' };

export default function TermsPage() {
  const mail = <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>;
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms govern your use of PostPilot ({LEGAL.site}), operated by {LEGAL.company}. By creating an account or using PostPilot, you agree to them.
      </p>

      <h2>1. The service</h2>
      <p>PostPilot lets you plan, schedule and publish content to your own Instagram professional accounts, Facebook Pages, YouTube channels and LinkedIn Pages, answer comments and messages on them, and view analytics and Meta ads reports for them.</p>

      <h2>2. Your account</h2>
      <ul>
        <li>You must be at least 18 and give accurate information.</li>
        <li>You are responsible for keeping your password and verification codes private, and for all activity in your workspaces.</li>
        <li>You may connect only social accounts that you own or are authorised to manage.</li>
      </ul>

      <h2>3. Your content</h2>
      <p>
        You keep all rights to the content you upload. You give us permission to store, process and publish it only as needed to provide the service you request.
        You are responsible for making sure your content is lawful and that you have the rights to it.
      </p>

      <h2>4. Acceptable use</h2>
      <p>You must not use PostPilot to:</p>
      <ul>
        <li>post spam, misleading, hateful, illegal or infringing content;</li>
        <li>break the rules of Meta (Facebook, Instagram, Messenger), YouTube, Google or LinkedIn;</li>
        <li>send unsolicited, automated or bulk messages to people who comment on or message your Pages and accounts;</li>
        <li>access accounts you are not authorised to manage;</li>
        <li>attack, overload or reverse-engineer the service.</li>
      </ul>
      <p>We may suspend accounts that break these rules.</p>

      <h2>5. Third-party platforms</h2>
      <p>
        Publishing, the inbox and reports depend on Facebook, Instagram, YouTube and LinkedIn. Your use of those platforms is governed by their own terms, including the{' '}
        <a href="https://help.instagram.com/581066165581870" target="_blank" rel="noreferrer">Instagram Terms of Use</a> and the{' '}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>.
        We are not responsible for outages, limits or changes made by those platforms.
      </p>

      <h2>6. Availability</h2>
      <p>We work to publish every post on time, but the service is provided &quot;as is&quot;. We do not guarantee it will be uninterrupted or error-free.</p>

      <h2>7. Plans and payment</h2>
      <p>Some features may require a paid plan. Prices and limits are shown before you subscribe. Fees already paid are non-refundable unless required by law.</p>

      <h2>8. Ending your use</h2>
      <p>You can stop using PostPilot and delete your account at any time. We may end or suspend access for breach of these terms. On termination, your data is deleted as described in our <a href="/privacy">Privacy Policy</a>.</p>

      <h2>9. Limitation of liability</h2>
      <p>To the extent permitted by law, {LEGAL.company} is not liable for indirect or consequential losses, lost profits or lost data. Our total liability is limited to the amount you paid us in the 12 months before the claim.</p>

      <h2>10. Governing law</h2>
      <p>These terms are governed by the laws of India. Courts in New Delhi have exclusive jurisdiction.</p>

      <h2>11. Changes</h2>
      <p>We may update these terms and will notify you of significant changes. Continuing to use PostPilot after that means you accept the new terms.</p>

      <h2>12. Contact</h2>
      <p>{LEGAL.company}<br />Email: {mail}</p>
    </LegalPage>
  );
}
