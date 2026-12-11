// Owner, 2026-12-11: a line with no "+", "over" or "under" is a "+" line: "Morant 25 pts" means 25 or more.
import { describe, expect, it } from 'vitest';
import { inferLegResult, soloSettle } from '@/lib/actuals';

describe('a bare number before a stat reads as N+', () => {
  it('"25 pts" is 25+', () => {
    expect(inferLegResult('Morant 25 pts', '25')).toBe('won');
    expect(inferLegResult('Morant 25 pts', '24 pts')).toBe('lost');
    expect(soloSettle('Shai 30 pts', '27', 'pending')).toBe('lost');
  });

  it('skips a period glued to its letters ("4Q", "2H") to find the line', () => {
    expect(inferLegResult('Jokic 2 4Q ass', '3')).toBe('won');
    expect(inferLegResult('Wemby 16 2h pts', '15')).toBe('lost');
    expect(inferLegResult('kyrie 5 clutch pts', '5')).toBe('won');
    expect(inferLegResult('Brunson 8 assists', '7')).toBe('lost');
  });

  it('reads nothing that is not a stat line', () => {
    // a handicap, a soccer market, a live "more" bet (counted from when it was placed), no stat word
    expect(inferLegResult('Kings +8,5', '5')).toBeNull();
    expect(inferLegResult('Celtics -5', '7')).toBeNull();
    expect(inferLegResult('Chelsea 2G', '3')).toBeNull();
    expect(inferLegResult('Curry 5 more pts', '30')).toBeNull();
    expect(inferLegResult('Kings 8', '9')).toBeNull();
  });

  it('"+", "over" and "under" still win over the bare rule', () => {
    expect(inferLegResult('Sabonis Under 7 2h pts', '8')).toBe('lost');
    expect(inferLegResult('Jokic 12+ ass', '11')).toBe('lost');
  });
});
