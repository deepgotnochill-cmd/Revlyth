import { readFileSync } from 'node:fs';

// Inline before the dashboard paints. Only the shadow tree changes during hydration.
const intro = readFileSync('src/intro.js', 'utf8');

export default function RevlythIntroPreloader() {
  return (
    <div id="revlyth-intro" aria-hidden="true">
      <script dangerouslySetInnerHTML={{ __html: intro }} />
    </div>
  );
}
