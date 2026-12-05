/**
 * Broadband Atlas: the welcome card shown once after the globe loads.
 *
 * Replaces the upstream first-run launcher (spy-satellite modes, space
 * missions) through startApplicationChrome's `initializeWelcome` hook, so
 * the upstream launcher's code and tests stay untouched. Wired in
 * src/standalone/startupChrome.js; styled in public/atlas.css.
 */
import { msg, t } from '../i18n/index.js';
import { cameraOf } from '../render/rendererOf.js';

export const INTRO_STORAGE_KEY = 'atlas:intro-seen:v1';

/** Nebraska, one of the states the pipeline has data for. */
export const NEBRASKA_VIEW = Object.freeze({
  lon: -97.6,
  lat: 41.3,
  height: 900_000,
});
/** Arizona: taller than wide, so the camera stands a little higher. */
export const ARIZONA_VIEW = Object.freeze({
  lon: -111.7,
  lat: 34.2,
  height: 1_150_000,
});
/** One "Explore" button per state with data, in this order. */
export const INTRO_STATES = Object.freeze([
  { label: msg('Explore Nebraska'), view: NEBRASKA_VIEW },
  { label: msg('Explore Arizona'), view: ARIZONA_VIEW },
]);

/** What the colours on the globe mean (colours set by broadband-pipeline). */
export const INTRO_LEGEND = Object.freeze([
  { color: '#ff8a8a', label: msg('Gap: no wired 100/20 Mbps') },
  { color: '#ffb020', label: msg('Partly served') },
  { color: '#3ddc84', label: msg('Served') },
  { color: '#fff08a', label: msg('Expansion targets') },
  { color: '#8cc4ff', label: msg('Spectrum coverage') },
  { color: '#c8a2ff', label: msg('Cox coverage') },
]);

function readSeen(storage) {
  try {
    return (
      (storage ?? globalThis.localStorage)?.getItem(INTRO_STORAGE_KEY) === '1'
    );
  } catch {
    return false; // private mode or blocked storage: just show it
  }
}

function writeSeen(storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(INTRO_STORAGE_KEY, '1');
  } catch {
    /* not remembered; it shows again next visit */
  }
}

/** Whether to show the card: not after a share link, not once dismissed. */
export function shouldShowIntro({ hasShareState = false, storage } = {}) {
  return !hasShareState && !readSeen(storage);
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Shows the welcome card. Same shape as initFirstRunExperience:
 * returns null when nothing is shown, else { dismiss, destroy }.
 */
export function initAtlasIntro({
  styleManager,
  dataManager = styleManager?._dataManager,
  documentRef = globalThis.document,
  storage,
} = {}) {
  const doc = documentRef;
  if (
    !doc?.body ||
    !shouldShowIntro({ hasShareState: styleManager?.hasShareState, storage })
  )
    return null;

  const card = el(doc, 'aside', 'atlas-intro');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-labelledby', 'atlas-intro-title');

  const title = el(doc, 'h2', 'atlas-intro-title', 'BROADBAND ATLAS');
  title.id = 'atlas-intro-title';
  title.setAttribute('translate', 'no');
  card.append(
    title,
    el(
      doc,
      'p',
      'atlas-intro-lead',
      t(
        'Where US homes and businesses still lack wired 100/20 Mbps broadband, mapped from free public data.',
      ),
    ),
  );

  const legend = el(doc, 'ul', 'atlas-intro-legend');
  for (const { color, label } of INTRO_LEGEND) {
    const item = el(doc, 'li');
    const swatch = el(doc, 'span', 'atlas-intro-swatch');
    swatch.style.background = color;
    item.append(swatch, el(doc, 'span', '', t(label)));
    legend.append(item);
  }
  card.append(
    legend,
    el(
      doc,
      'p',
      'atlas-intro-note',
      t(
        'Each hexagon is a few city blocks. Zoom in to see individual addresses. Data so far: Nebraska and Arizona.',
      ),
    ),
    el(
      doc,
      'p',
      'atlas-intro-source',
      t(
        'Sources: FCC Broadband Data Collection (June 2026) · National Address Database via Overture Maps',
      ),
    ),
  );

  const actions = el(doc, 'div', 'atlas-intro-actions');
  const explores = INTRO_STATES.map(({ label, view }) => {
    const button = el(doc, 'button', 'atlas-intro-primary', t(label));
    button.type = 'button';
    button.addEventListener('click', () => exploreState(view));
    return button;
  });
  const whole = el(
    doc,
    'button',
    'atlas-intro-secondary atlas-intro-wide',
    t('View the whole US'),
  );
  whole.type = 'button';
  actions.append(...explores, whole);
  card.append(actions);

  let closed = false;
  const onKey = (event) => {
    if (event.key === 'Escape') dismiss();
  };
  function destroy() {
    closed = true;
    doc.removeEventListener('keydown', onKey);
    card.remove();
  }
  function dismiss() {
    if (closed) return;
    writeSeen(storage);
    destroy();
  }

  function exploreState(view) {
    try {
      dataManager?.setEnabled?.('atlas-gaps', true, { origin: 'user' });
      const viewer = styleManager?.viewer;
      if (viewer) cameraOf(viewer).flyTo(view, { durationS: 2.5 });
    } catch (error) {
      console.warn('[Atlas intro] could not start the state view:', error);
    }
    dismiss();
  }
  whole.addEventListener('click', dismiss);
  doc.addEventListener('keydown', onKey);

  doc.body.append(card);
  explores[0]?.focus?.();
  return { dismiss, destroy };
}
