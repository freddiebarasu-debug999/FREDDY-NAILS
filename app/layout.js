import { seasonScript } from "@/lib/season";
import "./globals.css";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import InstallPrompt from "@/components/InstallPrompt";
import BookingSuccessPopup from "@/components/BookingSuccessPopup";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import SplashScreen from "@/components/SplashScreen";

// Fonts are loaded in the visitor's browser from Google Fonts (see <head>
// below) instead of being downloaded while the site is built. This means a
// temporary Google Fonts problem can never make a Vercel build fail.
const FONT_STYLES_URL =
  "https://fonts.googleapis.com/css2" +
  "?family=Anton" +
  "&family=Fraunces:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600" +
  "&family=Inter:wght@400;500;600" +
  "&family=Manrope:wght@400;500;600;700" +
  "&display=swap";

const FONT_VARIABLES_CSS =
  ":root{" +
  "--font-fraunces:'Fraunces',Georgia,'Times New Roman',serif;" +
  "--font-manrope:'Manrope',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;" +
  "--font-anton:'Anton','Archivo Black',Impact,'Arial Narrow',sans-serif;" +
  "--font-inter:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;" +
  "}";

const SITE_URL = "https://freddynails.co.za";

export const viewport = {
  themeColor: "#0c0b0a",
  width: "device-width",
  initialScale: 1,
};

export const metadata = {
  metadataBase: new URL(SITE_URL),
  manifest: "/manifest.json",
  applicationName: "Freddy Nails",
  appleWebApp: {
    capable: true,
    title: "Freddy Nails",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  title: "Freddy Nails | Nail Salon in Quigney, East London (KuGompo City)",
  description:
    "Luxury nail studio in Quigney, East London (KuGompo City). Acrylic and gel nails, pedicures, nail art and eyelash extensions. Book online with Freddy Nails.",
  keywords: [
    "nail salon East London",
    "nail salon KuGompo City",
    "acrylic nails East London",
    "gel nails East London",
    "nail art East London",
    "pedicure East London",
    "eyelash extensions East London",
    "nail technician Quigney",
    "Freddy Nails",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Freddy Nails",
    title: "Freddy Nails | Nail Salon in Quigney, East London",
    description:
      "Luxury acrylic and gel nails, pedicures, nail art and lash extensions in Quigney, East London (KuGompo City). Book online.",
    locale: "en_ZA",
    images: [{ url: "/hero-slide-1.jpg", alt: "Freddy Nails gold leaf signature set" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Freddy Nails | Nail Salon in Quigney, East London",
    description:
      "Luxury acrylic and gel nails, pedicures, nail art and lash extensions in Quigney, East London (KuGompo City).",
    images: ["/hero-slide-1.jpg"],
  },
  robots: { index: true, follow: true },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "NailSalon",
  "@id": `${SITE_URL}/#business`,
  name: "Freddy Nails",
  alternateName: "Freddy Nails Studio",
  description:
    "Freddy Nails is a luxury nail studio in Quigney, East London (KuGompo City), Eastern Cape, offering acrylic and gel manicures, pedicures, nail art, eyelash extensions and foot spa treatments by appointment.",
  url: SITE_URL,
  logo: `${SITE_URL}/freddy-nails-logo.png`,
  image: `${SITE_URL}/hero-slide-1.jpg`,
  telephone: "+27710888897",
  address: {
    "@type": "PostalAddress",
    streetAddress: "8 Rhodes Street",
    addressLocality: "Quigney, East London",
    addressRegion: "Eastern Cape",
    postalCode: "5201",
    addressCountry: "ZA",
  },
  geo: { "@type": "GeoCoordinates", latitude: -33.0200504, longitude: 27.9157993 },
  areaServed: [
    { "@type": "Place", name: "Quigney" },
    { "@type": "City", name: "East London" },
    { "@type": "City", name: "KuGompo City" },
  ],
  sameAs: ["https://instagram.com/nailsby_freddy", "https://tiktok.com/@nailsby_freddy"],
  knowsAbout: ["Acrylic nails", "Gel nails", "Nail art", "Pedicures", "Eyelash extensions", "Foot spa"],
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Freddy Nails services",
    itemListElement: [
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Acrylic nails" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Gel manicures" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Pedicures" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Nail art" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Eyelash extensions" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Foot spa" } },
    ],
  },
  potentialAction: {
    "@type": "ReserveAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${SITE_URL}/account/signup`,
      actionPlatform: ["http://schema.org/DesktopWebPlatform", "http://schema.org/MobileWebPlatform"],
    },
    result: { "@type": "Reservation", name: "Book a nail appointment" },
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: FONT_VARIABLES_CSS }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={FONT_STYLES_URL} />
      </head>
      <body className="font-sans antialiased">
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(sessionStorage.getItem("fn_splash")){document.documentElement.setAttribute("data-splash","off")}else{sessionStorage.setItem("fn_splash","1")}}catch(e){}',
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: seasonScript }} />
        <SplashScreen />
        <div className="ambient-orb ambient-orb-1" aria-hidden="true" />
        <div className="ambient-orb ambient-orb-2" aria-hidden="true" />
        <div className="ambient-orb ambient-orb-3" aria-hidden="true" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <AnnouncementBanner />
        {children}
        <ServiceWorkerRegister />
        <InstallPrompt />
        <BookingSuccessPopup />
      </body>
    </html>
  );
}
