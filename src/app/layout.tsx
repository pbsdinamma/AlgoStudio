import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'AlgoStudio — Interactive DSA Visualizer',
  description:
    'Client-side deterministic data structures and algorithms oscilloscope with reversible trace execution.',
};

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('algostudio:preferences:v1');var theme='dark';if(raw){var parsed=JSON.parse(raw);if(parsed&&parsed.version===1&&(parsed.theme==='light'||parsed.theme==='dark')){theme=parsed.theme;}}document.documentElement.dataset.theme=theme;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={GeistSans.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-bg font-sans text-text antialiased">{children}</body>
    </html>
  );
}
