import RevlythIntroPreloader from './RevlythIntroPreloader';

import { introCSS } from '../src/intro';
import type { ReactNode } from 'react';
const title = 'Revlyth · Repository intelligence';
const description = 'Explore GitHub activity, compare revisions and trace imports with source citations.';
const url = 'https://deepgotnochill-cmd.github.io/Revlyth/';
const images = [url + 'social-preview.png'];
export const metadata = {
  alternates:{canonical:url},
  openGraph:{title,description,url,type:'website',images},
  twitter:{card:'summary_large_image',title,description,images},
  icons:{icon:"./revlyth.svg"},title: 'Revlyth · Repository intelligence', description: 'Explore GitHub repository activity, source structure and evidence-backed insights. Made by Deep Datta Chaudhury.'};
export default function Layout({children}: {children: ReactNode}) {
  return (
    <html lang="en">
      <head>
        <style dangerouslySetInnerHTML={{ __html: introCSS }} />
        <link rel="preload" href="./geist-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="./geist-mono-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href="./dashboard.css" />
      </head>
      <body>
        <RevlythIntroPreloader />
        {children}
      </body>
    </html>
  );
}
