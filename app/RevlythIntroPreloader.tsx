import { introMarkup } from '../src/intro';

export default function RevlythIntroPreloader() {
  // A short or skipped intro can finish before React hydrates this opaque island.
  return <div id="revlyth-intro" aria-hidden="true" suppressHydrationWarning
    dangerouslySetInnerHTML={{ __html: introMarkup() }} />;
}
