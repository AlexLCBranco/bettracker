// BT-103: Enter and the arrow keys move between the name + odds boxes of the Betting tool's lines.

export type NavBox = 'name' | 'odds';

export interface NavFrom {
  key: string;
  box: NavBox;
  /** this line's place in its group (0-based) and how many lines the group has */
  line: number;
  lines: number;
  /** the line's Selection box is empty (odds-only testing) */
  nameEmpty: boolean;
  /** the caret, with nothing selected, sits at the start / end of the box's text */
  atStart: boolean;
  atEnd: boolean;
}

/** Where focus goes: a box of a line, a new line added at the end, or nowhere (the key keeps its usual job). */
export type NavTo = { line: number; box: NavBox } | { add: true; box: NavBox } | null;

export function lineNav(f: NavFrom): NavTo {
  switch (f.key) {
    case 'Enter': {
      if (f.box === 'name') return { line: f.line, box: 'odds' };
      const box: NavBox = f.nameEmpty ? 'odds' : 'name';
      return f.line + 1 < f.lines ? { line: f.line + 1, box } : { add: true, box };
    }
    case 'ArrowUp':
      return f.line > 0 ? { line: f.line - 1, box: f.box } : null;
    case 'ArrowDown':
      return f.line + 1 < f.lines ? { line: f.line + 1, box: f.box } : null;
    case 'ArrowLeft':
      return f.box === 'odds' && f.atStart ? { line: f.line, box: 'name' } : null;
    case 'ArrowRight':
      return f.box === 'name' && f.atEnd ? { line: f.line, box: 'odds' } : null;
    default:
      return null;
  }
}
