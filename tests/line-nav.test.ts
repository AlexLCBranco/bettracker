// BT-103: where Enter and the arrows send focus in the Betting tool's lines.
import { describe, expect, it } from 'vitest';
import { lineNav, type NavFrom } from '@/lib/lineNav';

const at = (p: Partial<NavFrom>): NavFrom => ({ key: 'Enter', box: 'name', line: 0, lines: 3, nameEmpty: false, atStart: false, atEnd: false, ...p });

describe('lineNav', () => {
  it('Enter: name → its odds → next name', () => {
    expect(lineNav(at({ box: 'name' }))).toEqual({ line: 0, box: 'odds' });
    expect(lineNav(at({ box: 'odds' }))).toEqual({ line: 1, box: 'name' });
  });
  it('Enter in odds with no name goes to the next odds', () => {
    expect(lineNav(at({ box: 'odds', nameEmpty: true }))).toEqual({ line: 1, box: 'odds' });
  });
  it('Enter in the last line adds one', () => {
    expect(lineNav(at({ box: 'odds', line: 2 }))).toEqual({ add: true, box: 'name' });
    expect(lineNav(at({ box: 'odds', line: 2, nameEmpty: true }))).toEqual({ add: true, box: 'odds' });
    expect(lineNav(at({ box: 'name', line: 2 }))).toEqual({ line: 2, box: 'odds' });
  });
  it('up / down keep the box, stop at the ends', () => {
    expect(lineNav(at({ key: 'ArrowUp', box: 'odds', line: 1 }))).toEqual({ line: 0, box: 'odds' });
    expect(lineNav(at({ key: 'ArrowUp', line: 0 }))).toBeNull();
    expect(lineNav(at({ key: 'ArrowDown', line: 1 }))).toEqual({ line: 2, box: 'name' });
    expect(lineNav(at({ key: 'ArrowDown', line: 2 }))).toBeNull();
  });
  it('left / right cross boxes only at the text edge', () => {
    expect(lineNav(at({ key: 'ArrowRight', box: 'name', atEnd: true }))).toEqual({ line: 0, box: 'odds' });
    expect(lineNav(at({ key: 'ArrowRight', box: 'name', atEnd: false }))).toBeNull();
    expect(lineNav(at({ key: 'ArrowLeft', box: 'odds', atStart: true }))).toEqual({ line: 0, box: 'name' });
    expect(lineNav(at({ key: 'ArrowLeft', box: 'odds', atStart: false }))).toBeNull();
    expect(lineNav(at({ key: 'ArrowRight', box: 'odds', atEnd: true }))).toBeNull();
    expect(lineNav(at({ key: 'ArrowLeft', box: 'name', atStart: true }))).toBeNull();
  });
  it('other keys do nothing', () => {
    expect(lineNav(at({ key: 'Tab' }))).toBeNull();
  });
});
