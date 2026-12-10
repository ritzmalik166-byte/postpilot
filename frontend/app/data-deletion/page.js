import { LegalPage, LEGAL } from '@/components/LegalPage';

export const metadata = { title: 'Data Deletion' };

export default function DataDeletionPage() {
  const mail = <a href={`mailto:${LEGAL.email}?subject=PostPilot%20data%20deletion%20request`}>{LEGAL.email}</a>;
  return (
    <LegalPage title="Data Deletion Instructions">
      <p>You can remove PostPilot&apos;s access and delete your data at any time. Choose whichever option suits you.</p>

      <h2>Option 1: Disconnect an account inside PostPilot</h2>
      <ol>
        <li>Sign in to PostPilot and open <b>Connections</b>.</li>
        <li>Click <b>Disconnect</b> next to the Facebook Page, Instagram account, YouTube channel or LinkedIn Page.</li>
        <li>Its access tokens are deleted immediately, together with the comments and messages PostPilot stored for it. PostPilot can no longer post to it or read its data.</li>
      </ol>

      <h2>Option 2: Remove access from Facebook or Instagram</h2>
      <ol>
        <li>Instagram: <b>Settings → Website permissions → Apps and websites</b>, find <b>PostPilot</b> and click <b>Remove</b>.</li>
        <li>Facebook: <b>Settings &amp; privacy → Settings → Business integrations</b>, select <b>PostPilot</b> and click <b>Remove</b>.</li>
      </ol>

      <h2>Option 3: Remove access from Google / YouTube</h2>
      <ol>
        <li>Go to <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.</li>
        <li>Select <b>PostPilot</b> and click <b>Remove access</b>.</li>
      </ol>

      <p>Removing access stops PostPilot from posting to or reading the account. To delete data we have already stored, use Option 4.</p>

      <h2>Option 4: Delete all your data</h2>
      <ol>
        <li>Email {mail} from the email address registered with PostPilot, with the subject &quot;PostPilot data deletion request&quot;.</li>
        <li>Mention the Facebook Pages, Instagram usernames or YouTube channels connected, if any.</li>
        <li>We confirm receipt within 3 working days and delete your account, connected-account tokens, posts, uploaded media, stored comments and messages, and analytics within 30 days.</li>
        <li>We email you a confirmation once deletion is complete.</li>
      </ol>
      <p>If you no longer have access to that email, write to us from any address with your Facebook Page, Instagram username or YouTube channel, and we will verify ownership before deleting.</p>
      <p>If you are not a PostPilot user but commented on or messaged a Facebook Page or Instagram account that uses PostPilot, email {mail} with the name of the Page or account. We delete your comments and messages from our systems within 30 days.</p>
      <p>Records we are legally required to keep (for example, invoices) are kept only for the period the law requires.</p>
    </LegalPage>
  );
}
