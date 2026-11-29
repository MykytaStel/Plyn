import { APP_VERSION } from '../../../appVersion';
import { FONT_CREDITS, LIBRARY_CREDITS, type Credit } from '../../../core/about/credits';
import { useI18n } from '../../../i18n';

export const SOURCE_URL = 'https://github.com/MykytaStel/Plyn';

/** The static privacy page (public/privacy.html), at the reader's language. */
export function privacyHref(locale: string): string {
  return locale === 'en' ? './privacy.html#en' : './privacy.html';
}

function CreditList({ credits }: { credits: readonly Credit[] }) {
  return (
    <ul className="about-credits">
      {credits.map((c) => (
        <li key={c.name}>
          <span>{c.name}</span> <span className="setting-hint-inline">{c.license}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Про Plyn (0.29): version and who makes it, this release's notes, privacy in
 * three sentences with a link to the full page, and the licenses (folded).
 */
export function AboutSection() {
  const i18n = useI18n();
  const t = i18n.m.settings.about;

  return (
    <>
      <div className="setting-group about-intro">
        <p className="about-version">{i18n.format(t.version, { version: APP_VERSION })}</p>
        <p className="setting-hint">{t.madeBy}</p>
        <a className="about-link" href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
          {t.source}
        </a>
      </div>

      <section className="setting-group" aria-labelledby="about-whats-new">
        <h3 id="about-whats-new" className="setting-label about-heading">
          {t.whatsNew}
        </h3>
        <ul className="about-list">
          {t.whatsNewItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="setting-group" aria-labelledby="about-privacy">
        <h3 id="about-privacy" className="setting-label about-heading">
          {t.privacy}
        </h3>
        {t.privacyLines.map((line) => (
          <p key={line} className="about-text">
            {line}
          </p>
        ))}
        <a className="about-link" href={privacyHref(i18n.locale)} target="_blank" rel="noopener">
          {t.privacyMore}
        </a>
      </section>

      <details className="setting-group about-licenses">
        <summary className="setting-label">{t.licenses}</summary>
        <p className="setting-hint">{t.licensesHint}</p>
        <h4 className="about-subheading">{t.fonts}</h4>
        <CreditList credits={FONT_CREDITS} />
        <h4 className="about-subheading">{t.libraries}</h4>
        <CreditList credits={LIBRARY_CREDITS} />
      </details>
    </>
  );
}
