import type { Metadata, Viewport } from "next"
import { Baloo_Thambi_2 } from "next/font/google"
import { ServiceWorker } from "@/components/service-worker"
import { Shell } from "@/components/shell"
import { AppProvider } from "@/lib/app-context"
import { LangProvider } from "@/lib/i18n"
import { PALETTE_BOOT } from "@/lib/palette"
import "./globals.css"

// The channels' font; it has Tamil and Latin letters
const baloo = Baloo_Thambi_2({ variable: "--font-baloo", subsets: ["latin", "tamil"], weight: ["400", "500", "600", "700", "800"] })

export const metadata: Metadata = {
  title: "Merry Frames Studio",
  description: "From Joy's clips to the Merry Farms and NivaJoyNithin YouTube channels",
  appleWebApp: { capable: true, title: "Merry Frames", statusBarStyle: "default" },
}

export const viewport: Viewport = { themeColor: "#2f4f5f", width: "device-width", initialScale: 1 }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* the colours chosen on this phone, applied before the page shows */}
        <script dangerouslySetInnerHTML={{ __html: PALETTE_BOOT }} />
      </head>
      <body className={`${baloo.variable} font-sans antialiased`}>
        <LangProvider>
          <AppProvider>
            <ServiceWorker />
            <Shell>{children}</Shell>
          </AppProvider>
        </LangProvider>
      </body>
    </html>
  )
}
