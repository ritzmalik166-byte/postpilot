import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import Providers from './providers';
import './globals.css';

export const metadata = {
  title: { default: 'PostPilot: Instagram scheduling and analytics', template: '%s · PostPilot' },
  description: 'Plan, schedule and publish Instagram posts, Reels, carousels and stories on time. Visual calendar, grid planner, analytics and full audit logs.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before paint to avoid a flash. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('pp_theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}" }} />
      </head>
      <body className="min-h-screen font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
