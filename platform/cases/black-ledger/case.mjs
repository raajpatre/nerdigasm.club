import { readerAssets, renderReaderShell } from './reader.mjs';

const exhibitGroups = [
  ['The case', 'C', 1],
  ['People at the scene', 'P', 5],
  ['The mansion', 'H', 5],
  ['The timeline', 'T', 13],
  ['The Map Room', 'M', 14]
];

export default {
  id: 'case-001',
  slug: 'black-ledger',
  issue: 1,
  title: 'Black Ledger',
  author: 'Rishit Jain',
  publishedOn: '2026-12-13',
  genre: 'Locked-room mystery',
  setting: 'Ballygunge, 1912',
  teaser: 'A man is found dead in a locked study. The key is still in his pocket, and five people at Shantiniketan House have an alibi.',
  cover: {
    file: new URL('./assets/cover.webp', import.meta.url),
    shareFile: new URL('./assets/share.jpg', import.meta.url),
    alt: 'An engraving of Shantiniketan House framed by palms and banyan trees',
    caption: 'Shantiniketan House, Ballygunge',
    width: 1104,
    height: 736
  },
  reader: {
    url: '/cases/black-ledger/read',
    render: renderReaderShell,
    assets: readerAssets,
    start: 'exhibit-C01',
    draftImport: '/media/black-ledger/reader/report-draft.js',
    exhibits: exhibitGroups.map(([label, prefix, count]) => ({
      label,
      ids: Array.from({ length: count }, (_, index) => prefix + String(index + 1).padStart(2, '0'))
    }))
  }
};
