import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PlynDocument } from '../../core/models/types';
import { uk } from '../../i18n/locales/uk';
import { addThoughtNote, db, putDocument } from '../../services/storage/db';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useReaderStore } from '../../store/useReaderStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { LibraryView } from './LibraryView';

function doc(id: string, completedOnce: boolean): PlynDocument {
  return {
    id,
    schemaVersion: 1,
    title: `Text ${id}`,
    text: 'one two three four five',
    charOffset: 0,
    currentIndex: 0,
    totalCards: 1,
    createdAt: 0,
    updatedAt: Number(id),
    bookmarkOffsets: [],
    completedOnce
  };
}

beforeEach(async () => {
  localStorage.setItem('plyn_onboarding_done_v1', '1');
  localStorage.removeItem('plyn_library_sort_v1');
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  await db.documents.clear();
  await db.texts.clear();
});

describe('LibraryView initial storage load', () => {
  it('does not flash an empty-library import editor while saved texts load', async () => {
    await putDocument(doc('1', false));
    render(<LibraryView />);
    expect(screen.queryByRole('button', { name: uk.library.fromUrl })).toBeNull();
    await screen.findByRole('heading', { level: 3, name: 'Text 1' });
    expect(screen.queryByRole('button', { name: uk.library.fromUrl })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: uk.library.expandEditor }));
    expect(await screen.findByRole('button', { name: uk.library.fromUrl })).toBeTruthy();
  });

  it('shows the import editor once an empty library has loaded', async () => {
    render(<LibraryView />);
    expect(await screen.findByRole('button', { name: uk.library.fromUrl })).toBeTruthy();
  });
});

describe('LibraryView micro start', () => {
  it('is offered for an unfinished text', async () => {
    await putDocument(doc('1', false));
    render(<LibraryView />);
    expect(await screen.findByText(uk.library.microStartLabel)).toBeTruthy();
  });

  it('is not offered when every text is finished', async () => {
    await putDocument(doc('1', true));
    await putDocument(doc('2', true));
    render(<LibraryView />);
    await screen.findByText('Text 1');
    expect(screen.queryByText(uk.library.microStartLabel)).toBeNull();
  });
});

describe('LibraryView session thoughts toast (0.27)', () => {
  it('shows once and its action opens the sheet with the heading', async () => {
    await db.thoughts.clear();
    const since = Date.now();
    await addThoughtNote('fresh thought');
    useReaderStore.setState({ lastSessionThoughts: { count: 1, since } });

    const { unmount } = render(<LibraryView />);
    expect(useReaderStore.getState().lastSessionThoughts).toBeNull();
    const view = await screen.findByRole('button', { name: uk.library.sessionThoughtsView });
    await userEvent.click(view);
    expect(
      await screen.findByRole('heading', { name: uk.thoughts.thisSession })
    ).toBeTruthy();

    unmount();
    render(<LibraryView />);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: uk.library.sessionThoughtsView })).toBeNull()
    );
  });
});

describe('LibraryView share target', () => {
  it('shows the shared-text notice once', async () => {
    window.history.replaceState({}, '', '/?text=hello%20there&title=Shared');
    render(<LibraryView />);
    expect(await screen.findAllByText(uk.library.feedback.sharedText)).toHaveLength(1);
    expect(window.location.search).toBe('');
  });
});

describe('LibraryView URL import', () => {
  it('names the link field, not only by its placeholder', async () => {
    render(<LibraryView />);
    await userEvent.click(await screen.findByRole('button', { name: uk.library.fromUrl }));
    const field = screen.getByRole('textbox', { name: uk.library.urlLabel });
    expect(field.getAttribute('type')).toBe('url');
  });

  it('moves focus into the link field it opens, and says whether it is open', async () => {
    // 0.32 (found by Firefox): the field appears above the button, so without
    // this a keyboard reader has to go back to find it.
    render(<LibraryView />);
    const toggle = await screen.findByRole('button', { name: uk.library.fromUrl });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: uk.library.urlLabel }));
  });
});

describe('LibraryView calm library (0.37)', () => {
  it('folds finished texts when active texts are present and toggles them on click', async () => {
    await putDocument(doc('1', false));
    await putDocument(doc('2', true));

    render(<LibraryView />);
    expect(await screen.findByRole('heading', { level: 3, name: 'Text 1' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3, name: 'Text 2' })).toBeNull();

    const toggle = screen.getByRole('button', { name: `${uk.library.finishedGroup} (1)` });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('heading', { level: 3, name: 'Text 2' })).toBeTruthy();
  });

  it('reveals matching finished texts while searching', async () => {
    await putDocument(doc('1', false));
    await putDocument({ ...doc('2', true), title: 'Finished Essay' });

    render(<LibraryView />);
    await screen.findByRole('heading', { level: 3, name: 'Text 1' });
    expect(screen.queryByRole('heading', { level: 3, name: 'Finished Essay' })).toBeNull();

    const search = screen.getByPlaceholderText(uk.library.searchPlaceholder);
    await userEvent.type(search, 'Essay');
    expect(await screen.findByRole('heading', { level: 3, name: 'Finished Essay' })).toBeTruthy();
  });

  it('sorts texts by title and remembers the choice', async () => {
    await putDocument({ ...doc('1', false), title: 'Яблуко', updatedAt: 300 });
    await putDocument({ ...doc('2', false), title: 'Абрикос', updatedAt: 100 });

    const { unmount } = render(<LibraryView />);
    await screen.findByRole('heading', { level: 3, name: 'Яблуко' });

    const sortSelect = screen.getByRole('combobox', { name: uk.library.sortLabel });
    await userEvent.selectOptions(sortSelect, 'title');

    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(['Абрикос', 'Яблуко']);
    expect(localStorage.getItem('plyn_library_sort_v1')).toBe('title');

    unmount();
    render(<LibraryView />);
    await screen.findByRole('heading', { level: 3, name: 'Абрикос' });
    const persistedTitles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(persistedTitles).toEqual(['Абрикос', 'Яблуко']);
  });
});
