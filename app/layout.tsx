import './globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: "anh's AI",
  description: 'Analyze and rank ad creatives by performance',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <div className="max-w-6xl mx-auto px-4 py-8">{children}</div>
      </body>
    </html>
  )
}


