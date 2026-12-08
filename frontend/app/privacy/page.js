import { LegalPage, LEGAL } from '@/components/LegalPage';

export const metadata = { title: 'Privacy Policy' };

export default function PrivacyPage() {
  const mail = <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>;
  return (
    <LegalPage title="Privacy Policy">
      <p>
        PostPilot ({LEGAL.site}) is a social media scheduling and analytics tool operated by {LEGAL.company} (&quot;we&quot;, &quot;us&quot;).
        This policy explains what information we collect, how we use it, and the choices you have.
      </p>

      <h2>1. Information we collect</h2>
      <ul>
        <li><b>Account information:</b> your name, email address, mobile number (for sign-in verification codes), password (stored only as a secure hash), profile photo, company and time zone.</li>
        <li><b>Connected social accounts:</b> when you connect Instagram (through Meta) or YouTube (through Google), we receive an access token and basic profile details: account ID, username, display name, profile picture, follower and media counts. If you connect Instagram through Facebook, we also receive the list of Facebook Pages you manage, so you can choose the Page linked to your Instagram account.</li>
        <li><b>Content you create:</b> captions, titles, descriptions, hashtags, images and videos you upload, and the schedule you set.</li>
        <li><b>Insights:</b> performance data for your own posts and accounts (reach, impressions, likes, comments, views) and comments on your posts.</li>
        <li><b>Google Drive (optional):</b> if you link a Drive folder, we read the list of videos in that folder and download only the files you choose to publish.</li>
        <li><b>Technical data:</b> IP address, browser type, sign-in times and an activity log of actions taken in your workspace, used for security. We use only essential cookies to keep you signed in.</li>
      </ul>

      <h2>2. How we use your information</h2>
      <ul>
        <li>To publish the posts, Reels, Stories, carousels and videos you schedule, to the accounts you choose, at the time you choose.</li>
        <li>To show you analytics and comments for your own accounts.</li>
        <li>To secure your account (verification codes, session management, audit logs).</li>
        <li>To provide support and send important service messages.</li>
      </ul>
      <p>We do <b>not</b> sell your data, use it for advertising, or use it to train AI models. We never post anything you have not created or scheduled.</p>

      <h2>3. Instagram and Meta data</h2>
      <p>
        We access Instagram professional accounts through the official Instagram Graph API, using only the permissions you grant on Meta&apos;s login screen
        (basic profile, content publishing, insights and comment management). Our use complies with the{' '}
        <a href="https://developers.facebook.com/terms" target="_blank" rel="noreferrer">Meta Platform Terms</a> and{' '}
        <a href="https://developers.facebook.com/devpolicy/" target="_blank" rel="noreferrer">Developer Policies</a>.
        You can remove PostPilot&apos;s access at any time from Instagram: Settings → Website permissions → Apps and websites, or from Facebook: Settings &amp; privacy → Settings → Business integrations.
      </p>

      <h2>4. YouTube and Google data</h2>
      <p>
        PostPilot uses YouTube API Services to upload videos and read channel details for the channels you connect. By using this feature you agree to the{' '}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>, and Google&apos;s use of data is described in the{' '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>.
        You can revoke access at any time at{' '}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.
      </p>
      <p>
        PostPilot&apos;s use and transfer of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.
        Google user data is used only to provide the features you see in PostPilot, is not transferred to others except as needed to provide those features or as required by law, and is never read by humans except with your consent, for security, or to comply with law.
      </p>

      <h2>5. Sharing</h2>
      <p>We share data only with:</p>
      <ul>
        <li>Meta and Google, to publish content and fetch insights on your behalf;</li>
        <li>service providers that host our servers, database and file storage, under confidentiality obligations;</li>
        <li>the SMS provider that delivers your verification codes (mobile number only);</li>
        <li>authorities, when required by law.</li>
      </ul>

      <h2>6. Storage and security</h2>
      <p>
        Access tokens are encrypted at rest (AES-256). All traffic uses HTTPS. Access within a workspace is controlled by roles, and every action is logged.
        No method of storage is 100% secure, but we follow industry practice to protect your data.
      </p>

      <h2>7. Retention</h2>
      <ul>
        <li>Data for a connected social account is kept while it stays connected. Disconnecting an account deletes its tokens immediately.</li>
        <li>Uploaded media and post records are kept until you delete them or your account.</li>
        <li>When you delete your PostPilot account, or we close it under our Terms, we delete your personal data within 30 days, except records we must keep by law.</li>
      </ul>

      <h2>8. Your rights</h2>
      <p>
        You can access, correct, export or delete your data at any time. Most of this can be done in the app (Profile and Accounts pages).
        For anything else, email {mail}. See <a href="/data-deletion">Data Deletion</a> for step-by-step instructions.
      </p>

      <h2>9. Children</h2>
      <p>PostPilot is not intended for anyone under 18, and we do not knowingly collect data from children.</p>

      <h2>10. Changes</h2>
      <p>We may update this policy. If the changes are significant, we will notify you by email or in the app before they take effect.</p>

      <h2>11. Contact</h2>
      <p>{LEGAL.company}<br />Email: {mail}</p>
    </LegalPage>
  );
}
