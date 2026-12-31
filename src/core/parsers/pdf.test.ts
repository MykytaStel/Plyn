import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parsePdfFile } from './pdf';

const mocked = vi.hoisted(() => ({
  getDocument: vi.fn(),
  destroy: vi.fn(),
  PasswordException: class PasswordException extends Error {},
  InvalidPDFException: class InvalidPDFException extends Error {}
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: mocked.getDocument,
  PasswordException: mocked.PasswordException,
  InvalidPDFException: mocked.InvalidPDFException
}));

function file() {
  return new File(['synthetic'], 'calm-note.pdf', { type: 'application/pdf' });
}

function loadedDoc(items: unknown[]) {
  return {
    numPages: 1,
    getPage: async () => ({ getTextContent: async () => ({ items }) }),
    getMetadata: async () => ({ info: {} }),
    getOutline: async () => []
  };
}

beforeEach(() => {
  mocked.getDocument.mockReset();
  mocked.destroy.mockReset().mockResolvedValue(undefined);
});

describe('PDF import error and resource lifecycle', () => {
  it.each([
    ['password', new mocked.PasswordException('Password'), 'pdf_password_required'],
    ['invalid', new mocked.InvalidPDFException('Invalid'), 'pdf_invalid']
  ])('preserves the typed %s error and destroys the loading task', async (_label, error, code) => {
    mocked.getDocument.mockReturnValue({ promise: Promise.reject(error), destroy: mocked.destroy });
    await expect(parsePdfFile(file())).rejects.toMatchObject({ code });
    expect(mocked.destroy).toHaveBeenCalledTimes(1);
  });

  it('keeps other errors generic instead of misclassifying them as scans', async () => {
    const error = new Error('worker unavailable');
    mocked.getDocument.mockReturnValue({ promise: Promise.reject(error), destroy: mocked.destroy });
    await expect(parsePdfFile(file())).rejects.toBe(error);
    expect(mocked.destroy).toHaveBeenCalledTimes(1);
  });

  it('reports no readable text and disposes resources even if cleanup rejects', async () => {
    mocked.getDocument.mockReturnValue({ promise: Promise.resolve(loadedDoc([])), destroy: mocked.destroy });
    mocked.destroy.mockRejectedValue(new Error('cleanup'));
    await expect(parsePdfFile(file())).rejects.toMatchObject({ code: 'pdf_no_text' });
    expect(mocked.destroy).toHaveBeenCalledTimes(1);
  });

  it('returns normal text and filename with cleanup on success', async () => {
    const items = [{ str: 'A calm note.', transform: [1, 0, 0, 12, 40, 100], width: 60, height: 12, hasEOL: true }];
    mocked.getDocument.mockReturnValue({ promise: Promise.resolve(loadedDoc(items)), destroy: mocked.destroy });
    await expect(parsePdfFile(file())).resolves.toMatchObject({ title: 'calm-note', text: 'A calm note.' });
    expect(mocked.destroy).toHaveBeenCalledTimes(1);
  });
});
