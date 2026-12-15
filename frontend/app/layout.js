import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import Providers from './providers';
import './globals.css';

export const metadata = {
  title: { default: 'PostPilot: Instagram scheduling and analytics', template: '%s · PostPilot' },
  description: 'Plan, schedule and publish Instagram posts, Reels, carousels and stories on time. Visual calendar, grid planner, analytics and full audit logs.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f6fb' },
    { media: '(prefers-color-scheme: dark)', color: '#0d0b13' },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme (and the admin console's own palette) before paint to avoid a flash. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var d=document.documentElement,t=localStorage.getItem('pp_theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))d.classList.add('dark');if(location.pathname.indexOf('/admin')===0)d.classList.add('admin-theme')}catch(e){}" }} />
      </head>
      <body className="min-h-dvh font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
