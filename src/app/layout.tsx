import type { Metadata, Viewport } from 'next';
import { Anybody, Schibsted_Grotesk } from 'next/font/google';
import { asset, me } from '@/data/content';
import './globals.css';

const display = Anybody({ subsets: ['latin'], axes: ['wdth'], variable: '--font-display' });
const text = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-text' });

const title = 'Ahmed Badr, computer vision and software';
const description =
  'Ahmed Badr builds software that sees: computer vision, drone swarms and the systems around them. Master’s student at Alamein International University and national team taekwondo athlete.';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://ahmedislamfarouk.github.io'),
  title,
  description,
  authors: [{ name: me.fullName }],
  openGraph: { title, description, type: 'website', images: [asset('/og.png')] },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#0b1c4a' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
