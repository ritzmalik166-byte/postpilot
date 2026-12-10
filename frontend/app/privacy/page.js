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
        <li><b>Connected social accounts:</b> when you connect Instagram or a Facebook Page (through Meta), YouTube (through Google) or LinkedIn, we receive an access token and basic profile details: account or Page ID, username, display name, profile picture, follower and media counts. When you sign in with Facebook, we receive only the Pages, Instagram accounts and ad accounts you tick on Meta&apos;s screen.</li>
        <li><b>Content you create:</b> captions, titles, descriptions, hashtags, images and videos you upload, and the schedule you set.</li>
        <li><b>Facebook Page content:</b> the posts on your Page, and the posts, photos and videos you publish to it from PostPilot.</li>
        <li><b>Comments:</b> comments and replies on your Facebook Page posts and Instagram posts, with the public name or username of the person who wrote them.</li>
        <li><b>Messages:</b> Messenger conversations with your Facebook Page and direct messages to your Instagram account, with the sender&apos;s name or username and a messaging ID that Meta issues for your Page only.</li>
        <li><b>Insights:</b> performance data for your own posts, Facebook Pages and Instagram accounts (reach, views, impressions, likes, comments, shares, Page visits, new followers).</li>
        <li><b>Ads reporting:</b> for the Meta ad accounts you allow, the list of campaigns and their results (amount spent, impressions, reach, clicks and cost per click). We only read this data; we cannot create or change ads.</li>
        <li><b>Google Drive (optional):</b> if you link a Drive folder, we read the list of videos in that folder and download only the files you choose to publish.</li>
        <li><b>Technical data:</b> IP address, browser type, sign-in times and an activity log of actions taken in your workspace, used for security. We use only essential cookies to keep you signed in.</li>
      </ul>

      <h2>2. How we use your information</h2>
      <ul>
        <li>To publish the posts, Reels, Stories, carousels and videos you schedule, to the accounts you choose, at the time you choose.</li>
        <li>To show comments and messages in your PostPilot inbox, and to send the replies your team writes there. Replies are always written by a person: PostPilot sends no automatic or bulk messages, and a direct message can be answered only within 24 hours of the person writing to you.</li>
        <li>To show you analytics for your own accounts and Pages, and reports for your own ad campaigns.</li>
        <li>To secure your account (verification codes, session management, audit logs).</li>
        <li>To provide support and send important service messages.</li>
      </ul>
      <p>We do <b>not</b> sell your data, use it for advertising, or use it to train AI models. We never post or send anything you have not created, scheduled or written. Comments, messages and ads data are shown only to the members of your own workspace.</p>

      <h2>3. Facebook, Instagram and Meta data</h2>
      <p>
        We access Facebook Pages, Instagram professional accounts and Meta ad accounts through Meta&apos;s official APIs, using only the permissions
        you grant on Meta&apos;s login screen. Each permission is used for one purpose:
      </p>
      <ul>
        <li><b>Listing your Pages and accounts</b> (pages_show_list, instagram_basic, business_management): so you can choose which Page or Instagram account to connect.</li>
        <li><b>Publishing</b> (pages_manage_posts, instagram_content_publish): to publish the posts you create or schedule.</li>
        <li><b>Reading Page content and comments</b> (pages_read_engagement, pages_read_user_content, instagram_manage_comments): to show your posts and the comments on them in the inbox.</li>
        <li><b>Replying to comments</b> (pages_manage_engagement, instagram_manage_comments): to post the replies your team writes.</li>
        <li><b>Messages</b> (pages_messaging, instagram_manage_messages): to show Messenger and Instagram direct messages in the inbox and send the replies your team writes.</li>
        <li><b>Notifications of new comments and messages</b> (pages_manage_metadata): to subscribe your Page to updates, so new items reach the inbox quickly.</li>
        <li><b>Insights</b> (read_insights, instagram_manage_insights): to show performance of your Page, account and posts.</li>
        <li><b>Ads reporting</b> (ads_read): to show results of your own ad campaigns. Read only.</li>
      </ul>
      <p>
        Our use complies with the{' '}
        <a href="https://developers.facebook.com/terms" target="_blank" rel="noreferrer">Meta Platform Terms</a> and{' '}
        <a href="https://developers.facebook.com/devpolicy/" target="_blank" rel="noreferrer">Developer Policies</a>.
        We do not use Meta data to build profiles of the people who comment or message, we do not combine it with data from other sources, and we do not share it with anyone outside your workspace.
        You can remove PostPilot&apos;s access at any time from Facebook: Settings &amp; privacy → Settings → Business integrations, or from Instagram: Settings → Website permissions → Apps and websites.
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
        <li>Meta, Google and LinkedIn, to publish content, send your replies and fetch insights on your behalf;</li>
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
        <li>Data for a connected social account is kept while it stays connected. Disconnecting an account deletes its tokens and the comments and messages stored for it immediately.</li>
        <li>Page insights and ads reports are read from Meta when you open them and are not stored on our servers.</li>
        <li>Uploaded media and post records are kept until you delete them or your account.</li>
        <li>When you delete your PostPilot account, or we close it under our Terms, we delete your personal data within 30 days, except records we must keep by law.</li>
      </ul>

      <h2>8. Your rights</h2>
      <p>
        You can access, correct, export or delete your data at any time. Most of this can be done in the app (Profile and Accounts pages).
        For anything else, email {mail}. See <a href="/data-deletion">Data Deletion</a> for step-by-step instructions.
        If you commented on or messaged a Page or Instagram account that uses PostPilot and want your comment or message removed from our systems, email {mail} with the name of the Page or account and we will delete it within 30 days.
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
