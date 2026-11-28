/**
 * Known axe findings that are kept on purpose, each with a reason (TESTING.md § L8).
 * Since 0.28 axe blocks at every impact, so anything not listed here fails the gate.
 */
export const A11Y_EXCEPTIONS: ReadonlyArray<{ selector: string; rule: string; reason: string }> = [
  {
    selector: '.card-context',
    rule: 'color-contrast',
    reason:
      'The faded tail of the previous card is a decorative, aria-hidden echo for re-orientation. ' +
      'Full contrast would compete with the card text, which is what the reader should look at. ' +
      'A reader who asks for more contrast gets it: under prefers-contrast: more and forced colors ' +
      'it is shown at full contrast (src/styles/a11y-media.css).'
  },
  {
    selector: '.counter-btn',
    rule: 'target-size',
    reason:
      'The 24 px progress hit area sits behind the header (z-index -1), so the counter wins every ' +
      'pixel where they overlap and stays a 31 px target. axe subtracts the overlap by geometry only.'
  },
  {
    selector: '.card-body',
    rule: 'scrollable-region-focusable',
    reason:
      'With very large text a card can be taller than the screen even at the shortest card length, ' +
      'and then it scrolls inside itself. It is keyboard-reachable through the card feed, which ' +
      'holds focus while reading: arrows, Space and j / k scroll inside the card before they turn ' +
      'it. A tab stop on the card itself would add a second, redundant stop on every long card.'
  }
];
