import type { Metadata, Viewport } from "next"
import { Baloo_Thambi_2 } from "next/font/google"
import { Shell } from "@/components/shell"
import { AppProvider } from "@/lib/app-context"
import "./globals.css"

// The channels' font; it has Tamil and Latin letters
const baloo = Baloo_Thambi_2({ variable: "--font-baloo", subsets: ["latin", "tamil"], weight: ["400", "500", "600", "700", "800"] })

export const metadata: Metadata = {
  title: "Merry Farms Studio",
  description: "From Joy's clips to the Merry Farms and NivaJoyNithin YouTube channels",
  appleWebApp: { capable: true, title: "MF Studio", statusBarStyle: "default" },
}

export const viewport: Viewport = { themeColor: "#a8262b", width: "device-width", initialScale: 1 }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${baloo.variable} font-sans antialiased`}>
        <AppProvider>
          <Shell>{children}</Shell>
        </AppProvider>
      </body>
    </html>
  )
}
