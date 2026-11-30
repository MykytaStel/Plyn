import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/index.css';
import { tokenizeWithAnchors } from '../../src/core/anchor/anchor';
import { SYLLABLE_HINT_MIN, syllableBreaks } from '../../src/core/syllables/syllables';

type SyllableStyle = 'dot' | 'gap' | 'tone';

/** The three EXP-03 displays (the app ships only tone). Boundaries are empty aria-hidden spans. */
function SyllableWord({ text, breaks, style, lead }: { text: string; breaks: number[]; style: SyllableStyle; lead: number }) {
  const cuts = [0, ...breaks, text.length];
  const parts = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [from, to] = [cuts[i], cuts[i + 1]];
    const bold = Math.min(to, lead) - from;
    parts.push(
      <span key={`s${i}`} className={i % 2 === 0 ? 'syl-odd' : 'mock-even'}>
        {bold > 0 ? <><span className="anchor-lead">{text.slice(from, from + bold)}</span>{text.slice(from + bold, to)}</> : text.slice(from, to)}
      </span>
    );
    if (i + 2 < cuts.length) parts.push(<span key={`b${i}`} className="mock-b" aria-hidden="true" />);
  }
  return <span className="mock-word" data-syllables={style}>{parts}</span>;
}

const TEXTS = {
  uk: 'Самостійність приходить поступово. Спершу ти читаєш короткі речення, потім довші, і з часом навіть найдовші слова, як-от «відповідальність» чи «перекладацький», перестають лякати.',
  en: 'Independence arrives gradually. First you read short sentences, then longer ones, and in time even the longest words, like “responsibility” or “understanding”, stop feeling heavy.'
} as const;
const THEMES = ['paper', 'dark', 'gray', 'mint'] as const;
const STYLES: (SyllableStyle | 'off')[] = ['off', 'dot', 'gap', 'tone'];

function Card({ text, style, anchor }: { text: string; style: SyllableStyle | 'off'; anchor: boolean }) {
  return (
    <div className={anchor ? 'card-body anchor-active' : 'card-body'}>
      <p className="card-text">
        {tokenizeWithAnchors(text).map((t, i) => {
          if (t.type !== 'word') return <span key={i}>{t.value}</span>;
          const word = `${t.lead}${t.rest}`;
          const breaks = style === 'off' ? [] : syllableBreaks(word);
          if (style !== 'off' && breaks.length + 1 >= SYLLABLE_HINT_MIN) {
            return <span key={i} className="word"><SyllableWord text={word} breaks={breaks} style={style} lead={anchor ? t.lead.length : 0} /></span>;
          }
          return anchor ? <span key={i} className="word"><span className="anchor-lead">{t.lead}</span>{t.rest}</span> : <span key={i} className="word">{word}</span>;
        })}
      </p>
    </div>
  );
}

function Mock() {
  const [lang, setLang] = useState<'uk' | 'en'>('uk');
  const [anchor, setAnchor] = useState(false);
  const [font, setFont] = useState('sans');
  return (
    <>
      <div className="mock-bar">
        <span>Text:</span>
        {(['uk', 'en'] as const).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l}</button>)}
        <span>Font:</span>
        {['sans', 'hyperlegible', 'dyslexic', 'serif'].map((f) => <button key={f} aria-pressed={font === f} onClick={() => setFont(f)}>{f}</button>)}
        <button aria-pressed={anchor} onClick={() => setAnchor(!anchor)}>Anchor</button>
      </div>
      {THEMES.map((theme) => (
        <section key={theme} className="mock-theme" data-theme={theme} data-font={font} lang={lang}>
          <h1>{theme}</h1>
          <div className="mock-grid">
            {STYLES.map((style) => (
              <div key={style} className="mock-cell">
                <h2>{style === 'off' ? 'Off (today)' : style}</h2>
                <Card text={TEXTS[lang]} style={style} anchor={anchor} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Mock /></StrictMode>);
