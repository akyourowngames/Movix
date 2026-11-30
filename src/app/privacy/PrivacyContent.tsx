'use client'

import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { useLanguage } from '@/components/LanguageProvider'
import { GITHUB_REPO, SITE_NAME } from '@/lib/site'

const EFFECTIVE_DATE = '30 November 2026'

interface Section {
  id: string
  en: string
  hi: string
  paragraphs: { en: string; hi: string }[]
}

const SECTIONS: Section[] = [
  {
    id: 'summary',
    en: 'The short version',
    hi: 'संक्षेप में',
    paragraphs: [
      {
        en: `We run a guest-first catalogue. Browsing works without an account. We use first-party cookies to count visits and to keep anonymous votes honest, and we store feedback so we can improve the product. We do not sell your data and we do not show ads.`,
        hi: `यह साइट बिना अकाउंट के भी चलती है। हम विज़िट गिनने और अनाम वोट सही रखने के लिए अपनी कुकीज़ इस्तेमाल करते हैं, और प्रोडक्ट सुधारने के लिए फीडबैक सेव करते हैं। हम आपका डेटा बेचते नहीं और विज्ञापन नहीं दिखाते।`,
      },
    ],
  },
  {
    id: 'collect',
    en: 'What we collect',
    hi: 'हम क्या एकत्र करते हैं',
    paragraphs: [
      {
        en: 'Account data (optional): email, display name, avatar, and — if you use Google sign-in — the name, email and profile picture Google shares. Stored in Supabase Auth and the profiles table.',
        hi: 'अकाउंट डेटा (वैकल्पिक): ईमेल, नाम, अवतार, और Google साइन-इन पर Google द्वारा साझा नाम, ईमेल व प्रोफ़ाइल फ़ोटो। यह Supabase Auth और profiles टेबल में रहता है।',
      },
      {
        en: 'Library data: watch history, watchlist, likes, resume points and watch-party rooms you create or join.',
        hi: 'लाइब्रेरी डेटा: देखी गई सामग्री, वॉचलिस्ट, पसंद, रिज़्यूम पॉइंट और आपके बनाए या जॉइन किए वॉच पार्टी रूम।',
      },
      {
        en: 'Feedback: star rating, improvement categories, optional free text, an optional email for follow-up, the page you were on, and an anonymous browser ID used to prevent duplicate submissions and votes.',
        hi: 'फीडबैक: रेटिंग, सुधार श्रेणियाँ, वैकल्पिक टेक्स्ट, संपर्क के लिए वैकल्पिक ईमेल, वह पेज जहाँ आप थे, और डुप्लिकेट रोकने के लिए एक अनाम ब्राउज़र आईडी।',
      },
      {
        en: 'Usage analytics: a random visitor ID, a 30-minute session ID, page path, referrer, coarse device type, country and user agent. We do not record IP addresses in analytics.',
        hi: 'उपयोग विश्लेषण: एक यादृच्छिक विज़िटर आईडी, 30 मिनट की सेशन आईडी, पेज पथ, रेफ़रर, डिवाइस प्रकार, देश और यूज़र एजेंट। एनालिटिक्स में हम IP पता संग्रहीत नहीं करते।',
      },
      {
        en: 'Technical logs from our host (Vercel) and database provider (Supabase) — requests, errors and timestamps — used for security and reliability.',
        hi: 'होस्ट (Vercel) और डेटाबेस (Supabase) के तकनीकी लॉग — अनुरोध, त्रुटियाँ और समय — सुरक्षा व विश्वसनीयता के लिए।',
      },
    ],
  },
  {
    id: 'cookies',
    en: 'Cookies & local storage',
    hi: 'कुकीज़ और लोकल स्टोरेज',
    paragraphs: [
      {
        en: 'Essential first-party cookies are set by our own domain. You can clear them from your browser at any time; doing so may create a new anonymous identity for votes and analytics.',
        hi: 'ज़रूरी कुकीज़ हमारे ही डोमेन से सेट होती हैं। आप इन्हें कभी भी ब्राउज़र से साफ़ कर सकते हैं; ऐसा करने पर वोट/एनालिटिक्स के लिए नई अनाम पहचान बन सकती है।',
      },
    ],
  },
  {
    id: 'use',
    en: 'How we use data',
    hi: 'डेटा का उपयोग',
    paragraphs: [
      {
        en: 'To operate the catalogue, sync your library across devices when signed in, resume playback, run watch parties, prevent abuse and rate-limit requests, aggregate usage statistics, triage feedback and publish a curated roadmap. Curated roadmap text is written by us; your raw feedback and email are never published.',
        hi: 'कैटलॉग चलाने, साइन-इन पर लाइब्रेरी सिंक करने, प्लेबैक रिज़्यूम करने, वॉच पार्टी चलाने, दुरुपयोग रोकने व दर-सीमा लगाने, उपयोग आँकड़े जोड़ने, फीडबैक छाँटने और सार्वजनिक रोडमैप बनाने के लिए। रोडमैप का टेक्स्ट हम स्वयं लिखते हैं; आपका कच्चा फीडबैक और ईमेल कभी प्रकाशित नहीं होते।',
      },
      {
        en: 'Anonymous upvotes use the browser ID or your account to count each person once. We do not display voters.',
        hi: 'अनाम वोट ब्राउज़र आईडी या आपके अकाउंट से एक व्यक्ति को एक वोट गिनते हैं। हम वोट देने वालों का नाम नहीं दिखाते।',
      },
    ],
  },
  {
    id: 'providers',
    en: 'Service providers',
    hi: 'सेवा प्रदाता',
    paragraphs: [
      {
        en: 'Supabase (database, authentication, file storage), Vercel (hosting and request logs), TMDB (film and series metadata — API requests only, no account data), and Google (only if you choose Google sign-in; Google provides your name, email and avatar under its own policy).',
        hi: 'Supabase (डेटाबेस, ऑथ, स्टोरेज), Vercel (होस्टिंग व लॉग), TMDB (फ़िल्म/सीरीज़ मेटाडेटा — केवल API अनुरोध, कोई अकाउंट डेटा नहीं), और Google (केवल Google साइन-इन चुनने पर; Google अपनी नीति के तहत नाम, ईमेल व अवतार देता है)।',
      },
      {
        en: `Google user data is used only to sign you in and display your profile in ${SITE_NAME}. It is not used for advertising, sold, or transferred to third parties except as needed to provide these features. This complies with the Google API Services User Data Policy, including the Limited Use requirements.`,
        hi: `Google उपयोगकर्ता डेटा केवल साइन-इन और ${SITE_NAME} में प्रोफ़ाइल दिखाने के लिए उपयोग होता है। इसे विज्ञापन के लिए इस्तेमाल, बिक्री या तीसरे पक्ष को हस्तांतरण नहीं किया जाता, सिवाय इन सुविधाओं के लिए आवश्यक होने पर। यह Google API Services User Data Policy के Limited Use नियमों का पालन करता है।`,
      },
    ],
  },
  {
    id: 'retention',
    en: 'Retention & deletion',
    hi: 'संग्रहण और हटाना',
    paragraphs: [
      {
        en: 'Accounts and libraries are kept until you delete them. Account deletion removes your profile, avatar, watch history, watchlist, likes and resume points. Feedback is kept for product analysis unless you ask us to delete it. Analytics data may be retained for aggregate reporting.',
        hi: 'अकाउंट और लाइब्रेरी तब तक रहते हैं जब तक आप हटाते नहीं। अकाउंट हटाने पर प्रोफ़ाइल, अवतार, इतिहास, वॉचलिस्ट, पसंद और रिज़्यूम पॉइंट हट जाते हैं। फीडबैक उत्पाद विश्लेषण के लिए रखा जाता है, जब तक आप हटाने को न कहें। एनालिटिक्स डेटा समग्र रिपोर्टिंग के लिए रखा जा सकता है।',
      },
    ],
  },
  {
    id: 'rights',
    en: 'Your choices & rights',
    hi: 'आपके अधिकार',
    paragraphs: [
      {
        en: 'You can clear your local guest library in the browser, clear the saved library from Account settings, delete your account from Account settings, and contact us to request feedback deletion or a copy of your data.',
        hi: 'आप ब्राउज़र से गेस्ट लाइब्रेरी साफ़ कर सकते हैं, अकाउंट सेटिंग्स से सेव लाइब्रेरी हटा सकते हैं, अकाउंट हटा सकते हैं, और फीडबैक हटाने या डेटा की प्रति के अनुरोध हेतु संपर्क कर सकते हैं।',
      },
    ],
  },
  {
    id: 'children',
    en: 'Children',
    hi: 'बच्चे',
    paragraphs: [
      {
        en: `${SITE_NAME} is not directed at children under 13. If you believe a child created an account, contact us and we will delete it.`,
        hi: `${SITE_NAME} 13 वर्ष से कम बच्चों के लिए नहीं है। यदि किसी बच्चे ने अकाउंट बनाया है, संपर्क करें — हम उसे हटा देंगे।`,
      },
    ],
  },
  {
    id: 'security',
    en: 'Security & transfers',
    hi: 'सुरक्षा और स्थानांतरण',
    paragraphs: [
      {
        en: 'Traffic is encrypted with HTTPS. Access to production data is limited, and database access is protected by row-level security. Our providers may process data outside your country, including the United States, with contractual safeguards.',
        hi: 'ट्रैफ़िक HTTPS से एन्क्रिप्टेड है। प्रोडक्शन डेटा तक पहुँच सीमित है और डेटाबेस रो-लेवल सुरक्षा से सुरक्षित है। हमारे प्रदाता अनुबंधित सुरक्षा उपायों के साथ आपके देश से बाहर (जैसे अमेरिका) डेटा संसाधित कर सकते हैं।',
      },
    ],
  },
  {
    id: 'changes',
    en: 'Changes & contact',
    hi: 'बदलाव और संपर्क',
    paragraphs: [
      {
        en: `We may update this policy; the effective date above will change. Questions or deletion requests: open an issue at ${GITHUB_REPO} or reach out via the author's GitHub profile.`,
        hi: `हम यह नीति अपडेट कर सकते हैं; ऊपर की प्रभावी तिथि बदलेगी। प्रश्न या हटाने के अनुरोध: ${GITHUB_REPO} पर issue खोलें या लेखक प्रोफ़ाइल से संपर्क करें।`,
      },
    ],
  },
]

const COOKIES = [
  {
    name: 'ch_vid',
    en: 'Anonymous visitor ID for analytics and vote dedupe',
    hi: 'एनालिटिक्स व वोट डुप्लिकेट रोकने हेतु अनाम विज़िटर आईडी',
    life: '1 year',
  },
  {
    name: 'ch_sid',
    en: 'Anonymous 30-minute session ID',
    hi: 'अनाम 30 मिनट की सेशन आईडी',
    life: '30 min',
  },
  {
    name: 'ch:feedback-fp:v1',
    en: 'Local browser ID for feedback and vote identity (no account needed)',
    hi: 'फीडबैक व वोट पहचान के लिए स्थानीय ब्राउज़र आईडी (अकाउंट ज़रूरी नहीं)',
    life: 'Until cleared',
  },
  {
    name: 'cinehindi:*',
    en: 'Language, guest library, release-note and prompt preferences',
    hi: 'भाषा, गेस्ट लाइब्रेरी, रिलीज़ नोट्स व प्रॉम्प्ट प्राथमिकताएँ',
    life: 'Until cleared',
  },
]

export default function PrivacyContent() {
  const { language } = useLanguage()
  const l = (en: string, hi: string) => (language === 'hi' ? hi : en)

  return (
    <>
      <header className="mt-6 border-b border-white/10 pb-8 sm:mt-8 sm:pb-10">
        <p className="eyebrow flex items-center gap-1.5 text-primary">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {l('Privacy', 'गोपनीयता')}
        </p>
        <h1 className="mt-2 max-w-3xl font-display text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">
          {l('Privacy policy', 'गोपनीयता नीति')}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          {l(
            'Plain language, no dark patterns. Here is exactly what CineHindi stores, why, and how to get rid of it.',
            'सरल भाषा, कोई छिपी शर्त नहीं। यहाँ बताया है CineHindi क्या सेव करता है, क्यों, और उसे कैसे हटाएँ।'
          )}
        </p>
        <p className="mt-3 text-xs text-white/40">
          {l('Effective', 'प्रभावी')} {EFFECTIVE_DATE}
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label={l('Sections', 'अनुभाग')} className="hidden lg:block">
          <ul className="sticky top-28 space-y-1 text-sm">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="block rounded-lg px-3 py-2 text-white/55 transition-colors hover:bg-white/5 hover:text-white"
                >
                  {l(section.en, section.hi)}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-5">
          {SECTIONS.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-28 rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6"
            >
              <h2 className="font-display text-xl font-semibold text-white">
                {l(section.en, section.hi)}
              </h2>
              <div className="mt-3 space-y-3 text-sm leading-6 text-muted-foreground sm:text-[15px] sm:leading-7">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph.en}>{l(paragraph.en, paragraph.hi)}</p>
                ))}
              </div>

              {section.id === 'cookies' ? (
                <ul className="mt-4 space-y-2">
                  {COOKIES.map((cookie) => (
                    <li
                      key={cookie.name}
                      className="grid grid-cols-1 gap-1 rounded-xl border border-white/10 bg-black/20 p-3 text-xs sm:grid-cols-[160px_minmax(0,1fr)_auto] sm:items-center sm:gap-3"
                    >
                      <code className="font-mono text-[11px] text-primary">{cookie.name}</code>
                      <span className="text-white/65">{l(cookie.en, cookie.hi)}</span>
                      <span className="text-white/40">{l(cookie.life, cookie.life)}</span>
                    </li>
                  ))}
                  <li className="grid grid-cols-1 gap-1 rounded-xl border border-white/10 bg-black/20 p-3 text-xs sm:grid-cols-[160px_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                    <code className="font-mono text-[11px] text-primary">sb-*</code>
                    <span className="text-white/65">
                      {l(
                        'Supabase session cookie when you are signed in',
                        'साइन-इन होने पर Supabase सेशन कुकी'
                      )}
                    </span>
                    <span className="text-white/40">{l('Session', 'सेशन')}</span>
                  </li>
                </ul>
              ) : null}

              {section.id === 'rights' ? (
                <p className="mt-3 text-sm">
                  <Link href="/account" className="text-primary underline-offset-4 hover:underline">
                    {l('Open account settings', 'अकाउंट सेटिंग्स खोलें')}
                  </Link>
                </p>
              ) : null}
            </section>
          ))}

          <p className="text-xs leading-6 text-white/35">
            {l(
              'This page describes current practice and is not legal advice.',
              'यह पेज वर्तमान प्रक्रिया बताता है और कानूनी सलाह नहीं है।'
            )}
          </p>
        </div>
      </div>
    </>
  )
}
