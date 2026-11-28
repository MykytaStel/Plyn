import type {
  ColumnWidthPreset,
  FontFamilyPreset,
  LetterSpacingPreset,
  ThemeMode
} from '../../../core/models/types';
import { useI18n } from '../../../i18n';
import { useRadioGroup } from '../../shared/useRadioGroup';
import { useSettingsStore } from '../../../store/useSettingsStore';

const THEME_VALUES: ThemeMode[] = ['dark', 'paper', 'gray', 'mint'];
const FONT_VALUES: FontFamilyPreset[] = ['sans', 'hyperlegible', 'dyslexic', 'serif'];
const SPACING_VALUES: LetterSpacingPreset[] = ['normal', 'wide', 'extra'];
const WIDTH_VALUES: ColumnWidthPreset[] = ['narrow', 'standard'];

/** Вигляд: theme, font, text size, line height, spacing, column width. */
export function AppearanceSection() {
  const t = useI18n().m.settings;
  const THEMES = THEME_VALUES.map((value) => ({ value, label: t.themes[value] }));
  const FONTS = FONT_VALUES.map((value) => ({ value, label: t.fonts[value] }));
  const SPACINGS = SPACING_VALUES.map((value) => ({ value, label: t.spacings[value] }));
  const WIDTHS = WIDTH_VALUES.map((value) => ({ value, label: t.widths[value] }));
  const { theme, fontFamily, letterSpacing, columnWidth, fontSize, lineHeight, updateSettings } =
    useSettingsStore();
  const selectTheme = (value: ThemeMode) => updateSettings({ theme: value });
  const themeGroup = useRadioGroup(THEME_VALUES, theme, selectTheme);
  const selectFontFamily = (value: FontFamilyPreset) => updateSettings({ fontFamily: value });
  const fontGroup = useRadioGroup(FONT_VALUES, fontFamily, selectFontFamily);
  const selectLetterSpacing = (value: LetterSpacingPreset) => updateSettings({ letterSpacing: value });
  const spacingGroup = useRadioGroup(SPACING_VALUES, letterSpacing, selectLetterSpacing);
  const selectColumnWidth = (value: ColumnWidthPreset) => updateSettings({ columnWidth: value });
  const widthGroup = useRadioGroup(WIDTH_VALUES, columnWidth, selectColumnWidth);

  return (
    <>
      <div className="setting-group">
        <span className="setting-label">{t.theme}</span>
        <div
          className="segmented segmented-4"
          role="radiogroup"
          aria-label={t.themeChoice}
          {...themeGroup.groupProps}
        >
          {THEMES.map((item) => (
            <button
              key={item.value}
              type="button"
              {...themeGroup.itemProps(item.value)}
              className={`seg-btn ${theme === item.value ? 'is-active' : ''}`}
              onClick={() => selectTheme(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-group">
        <span className="setting-label">{t.font}</span>
        <div
          className="segmented segmented-4 segmented-wrap"
          role="radiogroup"
          aria-label={t.fontChoice}
          {...fontGroup.groupProps}
        >
          {FONTS.map((item) => (
            <button
              key={item.value}
              type="button"
              {...fontGroup.itemProps(item.value)}
              className={`seg-btn ${fontFamily === item.value ? 'is-active' : ''}`}
              onClick={() => selectFontFamily(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-group">
        <div className="setting-label-row">
          <label htmlFor="range-font-size" className="setting-label">
            {t.fontSize}
          </label>
          <span className="setting-value">{fontSize} px</span>
        </div>
        <input
          id="range-font-size"
          type="range"
          min={18}
          max={34}
          step={1}
          value={fontSize}
          onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })}
        />
      </div>

      <div className="setting-group">
        <div className="setting-label-row">
          <label htmlFor="range-line-height" className="setting-label">
            {t.lineHeight}
          </label>
          <span className="setting-value">{lineHeight.toFixed(2)}</span>
        </div>
        <input
          id="range-line-height"
          type="range"
          min={1.4}
          max={2.2}
          step={0.05}
          value={lineHeight}
          onChange={(e) =>
            updateSettings({ lineHeight: Number(e.target.value) })
          }
        />
      </div>

      <div className="setting-group">
        <span className="setting-label">{t.spacing}</span>
        <div
          className="segmented"
          role="radiogroup"
          aria-label={t.spacing}
          {...spacingGroup.groupProps}
        >
          {SPACINGS.map((item) => (
            <button
              key={item.value}
              type="button"
              {...spacingGroup.itemProps(item.value)}
              className={`seg-btn ${letterSpacing === item.value ? 'is-active' : ''}`}
              onClick={() => selectLetterSpacing(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-group">
        <span className="setting-label">{t.width}</span>
        <div
          className="segmented segmented-2"
          role="radiogroup"
          aria-label={t.width}
          {...widthGroup.groupProps}
        >
          {WIDTHS.map((item) => (
            <button
              key={item.value}
              type="button"
              {...widthGroup.itemProps(item.value)}
              className={`seg-btn ${columnWidth === item.value ? 'is-active' : ''}`}
              onClick={() => selectColumnWidth(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
