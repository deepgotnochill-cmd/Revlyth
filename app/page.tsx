import Script from 'next/script';
export default function Dashboard() {
  const release = process.env.GITHUB_SHA;
  const script = release ? './dashboard.js?v=' + release : './dashboard.js';
  return <main id="revlyth" data-api={process.env.NEXT_PUBLIC_API_URL || ''}><noscript><style>{"#revlyth-intro{display:none!important}html,body{overflow:auto!important}"}</style><article><h1>Revlyth</h1><p>Understand a public GitHub repository in minutes.</p><p>Explore GitHub activity, compare revisions and trace imports with source citations.</p><p>Preview the saved react/react snapshot with JavaScript enabled, or <a href="https://github.com/react/react/tree/33e52451f2ab39e0a4d186256b2b4d55277e6041">browse the sampled revision</a>.</p></article></noscript><Script src={script} type="module" strategy="afterInteractive" /></main>;
}
