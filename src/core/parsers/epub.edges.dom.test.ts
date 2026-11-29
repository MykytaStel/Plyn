import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PlynError } from '../errors';
import { parseEpubFile } from './epub';

/**
 * 0.30: the untidy EPUBs real books are, beyond the clean ones in
 * epub.dom.test.ts and the golden files: odd paths, tables of contents with
 * gaps, chapters without paragraphs. Self-written fixtures (TESTING.md rule 3).
 */

const CONTAINER = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OPS/book/content.opf"/></rootfiles>
</container>`;

const xhtml = (body: string, head = '<title>x</title>') =>
  `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head>${head}</head><body>${body}</body></html>`;

function epub(files: Record<string, string>): File {
  const zipped = zipSync(Object.fromEntries(Object.entries(files).map(([p, t]) => [p, strToU8(t)])));
  return new File([zipped], 'untidy_book.epub', { type: 'application/epub+zip' });
}

function opf({
  metadata = '<dc:title>Book</dc:title>',
  manifest,
  spine
}: {
  metadata?: string | null;
  manifest: string;
  spine: string | null;
}): string {
  return `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/" version="3.0">
  ${metadata === null ? '' : `<metadata>${metadata}</metadata>`}
  <manifest>${manifest}</manifest>
  ${spine ?? ''}
</package>`;
}

describe('EPUB edges (0.30)', () => {
  it('resolves ../ and ./ paths from the package file', async () => {
    const book = epub({
      'META-INF/container.xml': CONTAINER,
      'OPS/book/content.opf': opf({
        manifest: '<item id="c" href="../text/./c1.xhtml"/><item id="broken"/>',
        spine: '<spine><itemref idref="c"/><itemref/></spine>'
      }),
      'OPS/text/c1.xhtml': xhtml('<p>Up one folder and back down.</p>')
    });
    expect((await parseEpubFile(book)).text).toBe('Up one folder and back down.');
  });

  it('takes the title from the file name and joins repeated authors once', async () => {
    const book = epub({
      'META-INF/container.xml': CONTAINER,
      'OPS/book/content.opf': opf({
        metadata: '<dc:creator>Леся Українка</dc:creator><dc:creator> Леся  Українка </dc:creator><dc:creator>Іван Франко</dc:creator>',
        manifest: '<item id="c" href="c.xhtml"/>',
        spine: '<spine><itemref idref="c"/></spine>'
      }),
      'OPS/book/c.xhtml': xhtml('<p>Text.</p>')
    });
    const parsed = await parseEpubFile(book);
    expect(parsed.title).toBe('untidy book');
    expect(parsed.author).toBe('Леся Українка, Іван Франко');
  });

  it('reads a chapter with no paragraphs as its plain text, and skips an empty one', async () => {
    const book = epub({
      'META-INF/container.xml': CONTAINER,
      'OPS/book/content.opf': opf({
        manifest: '<item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/>',
        spine: '<spine><itemref idref="a"/><itemref idref="b"/></spine>'
      }),
      'OPS/book/a.xhtml': xhtml('<div>Loose text <span>in a div</span>.</div>'),
      'OPS/book/b.xhtml': xhtml('<div>   </div>')
    });
    expect((await parseEpubFile(book)).text).toBe('Loose text in a div.');
  });

  it('reads a chapter that is not well-formed XHTML as HTML', async () => {
    const book = epub({
      'META-INF/container.xml': CONTAINER,
      'OPS/book/content.opf': opf({
        manifest: '<item id="a" href="a.html"/>',
        spine: '<spine><itemref idref="a"/></spine>'
      }),
      'OPS/book/a.html': '<html><body><p>Unclosed paragraph<p>Second one</body></html>'
    });
    expect((await parseEpubFile(book)).text).toContain('Second one');
  });

  it('without a spine there is no text', async () => {
    const book = epub({
      'META-INF/container.xml': CONTAINER,
      'OPS/book/content.opf': opf({ metadata: null, manifest: '<item id="a" href="a.xhtml"/>', spine: null }),
      'OPS/book/a.xhtml': xhtml('<p>Never read.</p>')
    });
    await expect(parseEpubFile(book)).rejects.toEqual(new PlynError('epub_no_text'));
  });

  it('a container without a rootfile is epub_no_manifest', async () => {
    const book = epub({
      'META-INF/container.xml': '<container><rootfiles/></container>'
    });
    await expect(parseEpubFile(book)).rejects.toEqual(new PlynError('epub_no_manifest'));
  });

  describe('contents', () => {
    const chapters = {
      'OPS/book/c1.xhtml': xhtml('<h1 id="one">One</h1><p>First chapter text.</p><p id="mid">Middle.</p>'),
      'OPS/book/c2.xhtml': xhtml('<h1>Two</h1><p>Second chapter text.</p><div id="end"></div>')
    };
    const manifest = '<item id="c1" href="c1.xhtml"/><item id="c2" href="c2.xhtml"/>';

    it('EPUB 3: a nav without epub:type, nested lists, entries without links and fragments', async () => {
      const nav = xhtml(`<nav><ol>
        <li><a href="c1.xhtml#one">One</a>
          <ol><li><a href="#mid">Middle</a></li><li><span>No link</span></li></ol></li>
        <li><a href="c2.xhtml#end">Two (end)</a></li>
        <li><a href="c2.xhtml#nowhere">Two</a></li>
      </ol></nav>`);
      const book = epub({
        'META-INF/container.xml': CONTAINER,
        'OPS/book/content.opf': opf({
          manifest: `<item id="nav" href="nav.xhtml" properties="nav"/>${manifest}`,
          spine: '<spine><itemref idref="c1"/><itemref idref="c2"/></spine>'
        }),
        'OPS/book/nav.xhtml': nav,
        ...chapters
      });
      const parsed = await parseEpubFile(book);
      // "#mid" points into nav.xhtml, which is not in the spine; "No link" has
      // no href; an anchor after the last block of the book points past the
      // text (joinBlocks drops it); a missing anchor lands at its file's start.
      expect(parsed.chapters).toEqual([
        { title: 'One', offset: 0, level: 0 },
        { title: 'Two', offset: parsed.text.indexOf('Two'), level: 0 }
      ]);
    });

    it('EPUB 2: the NCX named by the spine, skipping points without a source or a title', async () => {
      const ncx = `<?xml version="1.0"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>
  <navPoint><navLabel><text>One</text></navLabel><content src="c1.xhtml"/>
    <navPoint><navLabel><text>No source</text></navLabel></navPoint>
  </navPoint>
  <navPoint><navLabel><text>Two</text></navLabel><content src="c2.xhtml"/></navPoint>
  <navPoint><navLabel><text>   </text></navLabel><content src="c2.xhtml"/></navPoint>
</navMap></ncx>`;
      const book = epub({
        'META-INF/container.xml': CONTAINER,
        'OPS/book/content.opf': opf({
          manifest: `<item id="toc" href="toc.ncx"/>${manifest}`,
          spine: '<spine toc="toc"><itemref idref="c1"/><itemref idref="c2"/></spine>'
        }),
        'OPS/book/toc.ncx': ncx,
        ...chapters
      });
      const parsed = await parseEpubFile(book);
      expect(parsed.chapters?.map((c) => [c.title, c.level])).toEqual([
        ['One', 0],
        ['Two', 0]
      ]);
    });

    it('a nav file that is missing, or an NCX without a navMap, gives no contents', async () => {
      const book = epub({
        'META-INF/container.xml': CONTAINER,
        'OPS/book/content.opf': opf({
          manifest: `<item id="nav" href="gone.xhtml" properties="nav"/><item id="toc" href="toc.ncx" media-type="application/x-dtbncx+xml"/>${manifest}`,
          spine: '<spine><itemref idref="c1"/><itemref idref="c2"/></spine>'
        }),
        'OPS/book/toc.ncx': '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"/>',
        ...chapters
      });
      expect((await parseEpubFile(book)).chapters).toBeUndefined();
    });
  });
});
