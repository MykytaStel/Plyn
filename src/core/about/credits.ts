/**
 * Fonts and libraries that ship inside Plyn, with their licenses (0.29,
 * Settings → About). Names and license ids are proper nouns, not copy, so
 * they stay out of the dictionaries. `credits.test.ts` checks this list
 * against package.json and each package's own license field.
 */

export interface Credit {
  name: string;
  /** SPDX id where the package has one. */
  license: string;
  /** The npm package it comes from; absent for files kept in this repository. */
  packageName?: string;
}

export const FONT_CREDITS: readonly Credit[] = [
  // Self-hosted: src/assets/fonts/fixel/OFL.txt
  { name: 'Fixel Text (MacPaw)', license: 'OFL-1.1' },
  { name: 'Atkinson Hyperlegible', license: 'OFL-1.1', packageName: '@fontsource/atkinson-hyperlegible' },
  { name: 'Andika (SIL)', license: 'OFL-1.1', packageName: '@fontsource/andika' },
  { name: 'Literata', license: 'OFL-1.1', packageName: '@fontsource/literata' },
  { name: 'Lexend', license: 'OFL-1.1', packageName: '@fontsource/lexend' },
  // The package says "SEE LICENSE IN README.md": a free license on Bitstream Vera.
  { name: 'OpenDyslexic', license: 'Bitstream Vera', packageName: 'open-dyslexic' }
];

export const LIBRARY_CREDITS: readonly Credit[] = [
  { name: 'React', license: 'MIT', packageName: 'react' },
  { name: 'React DOM', license: 'MIT', packageName: 'react-dom' },
  { name: 'Dexie', license: 'Apache-2.0', packageName: 'dexie' },
  { name: 'Dexie React Hooks', license: 'Apache-2.0', packageName: 'dexie-react-hooks' },
  { name: 'Zustand', license: 'MIT', packageName: 'zustand' },
  { name: 'PDF.js', license: 'Apache-2.0', packageName: 'pdfjs-dist' },
  { name: 'fflate', license: 'MIT', packageName: 'fflate' },
  { name: 'Lucide', license: 'ISC', packageName: 'lucide-react' },
  // In the service worker and its registration (vite-plugin-pwa).
  { name: 'Workbox', license: 'MIT', packageName: 'workbox-window' }
];
