import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import ChromeGate from '@/components/ChromeGate'
import AnalyticsTracker from '@/components/AnalyticsTracker'
import ImageFallbackWatcher from '@/components/ImageFallbackWatcher'
import { AuthProvider } from '@/components/AuthProvider'
import GuestWatchPrompt from '@/components/auth/GuestWatchPrompt'
import { LanguageProvider } from '@/components/LanguageProvider'
import { ToastProvider } from '@/components/ui/toast'
import { FeedbackProvider } from '@/components/feedback/FeedbackProvider'
import FeedbackLauncher from '@/components/feedback/FeedbackLauncher'
import WhatsNewDialog from '@/components/WhatsNewDialog'
import AnnouncementDialog from '@/components/AnnouncementDialog'
import InstallPrompt from '@/components/pwa/InstallPrompt'
import ServiceWorkerRegistrar from '@/components/pwa/ServiceWorkerRegistrar'
import OAuthErrorRedirect from '@/components/OAuthErrorRedirect'
import PushOptIn from '@/components/PushOptIn'
import MonetagInPagePush from '@/components/MonetagInPagePush'
import TelegramFloat from '@/components/TelegramFloat'
import { SidebarProvider } from '@/components/navigation/SidebarProvider'
import AppSidebar from '@/components/navigation/AppSidebar'
import {
  AUTHOR,
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_URL,
  serializeJsonLd,
  siteJsonLd,
} from '@/lib/site'

const inter = localFont({
  src: '../fonts/inter-variable.woff2',
  variable: '--font-inter',
  weight: '100 900',
  display: 'swap',
})

const geistMono = localFont({
  src: '../fonts/geist-mono-variable.woff2',
  variable: '--font-geist-mono',
  weight: '100 900',
  display: 'swap',
})

const defaultTitle = `${SITE_NAME} — Premium Movies, Web Series & K-Dramas`
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: defaultTitle,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: AUTHOR.name, url: AUTHOR.url }],
  creator: `${AUTHOR.name} (${AUTHOR.alternateName})`,
  publisher: SITE_NAME,
  keywords: SITE_KEYWORDS,
  category: 'entertainment',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: SITE_NAME,
    title: defaultTitle,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: defaultTitle,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  verification: googleVerification ? { google: googleVerification } : undefined,
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: 'black-translucent',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0d0f',
  colorScheme: 'dark',
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <head>
        {/* Apply the stored language before paint to avoid a bilingual flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var l=localStorage.getItem('cinehindi:lang');if(l!=='hi'&&l!=='en')l='en';document.documentElement.dataset.lang=l;document.documentElement.lang=l==='hi'?'hi':'en';}catch(e){document.documentElement.dataset.lang='en';}})();",
          }}
        />
        {/* Capture the install prompt before hydration so the banner can offer it later. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.__chInstallEvent=null;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__chInstallEvent=e;});",
          }}
        />
        <link rel="preconnect" href="https://image.tmdb.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
        {/* Static, locally generated JSON-LD; serializeJsonLd escapes markup. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(siteJsonLd) }}
        />
      </head>
      <body className={`${inter.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground min-h-screen selection:bg-primary/30 selection:text-white`}>
        <LanguageProvider>
          <AuthProvider>
            <ToastProvider>
              <FeedbackProvider>
                <SidebarProvider>
                  <ChromeGate>
                    <AppSidebar />
                  </ChromeGate>
                  <ChromeGate>
                    <Navbar />
                  </ChromeGate>
                  {children}
                  <GuestWatchPrompt />
                  <ChromeGate>
                    <Footer />
                  </ChromeGate>
                </SidebarProvider>
                <ChromeGate>
                  <FeedbackLauncher />
                </ChromeGate>
                <ChromeGate>
                  <WhatsNewDialog />
                </ChromeGate>
                <ChromeGate>
                  <AnnouncementDialog />
                </ChromeGate>
                <ChromeGate>
                  <InstallPrompt />
                </ChromeGate>
                <ServiceWorkerRegistrar />
                <AnalyticsTracker />
                <ImageFallbackWatcher />
                <OAuthErrorRedirect />
                <PushOptIn />
                <MonetagInPagePush />
                <TelegramFloat />
              </FeedbackProvider>
            </ToastProvider>
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  )
}
