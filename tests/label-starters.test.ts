// BT-109: label suggestions follow the bet's sport and market: labels used there (most used first), then the starter
// list (moneyline only for now), then the other labels; a football starter is never offered on an NBA bet.
import { describe, expect, it } from 'vitest';
import { buildIndex, labelContext, suggest } from '@/lib/autocomplete';
import { isMoneyline, starterLabels } from '@/lib/labelStarters';
import { readLabelTones, toneOf, withTone } from '@/lib/labelTone';
import { bet, leg } from './helpers';

const NOW = Date.parse('2026-12-15T12:00:00Z');
const at = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString();
const nba = (market: string, label: string, daysAgo: number) => bet({ label, legs: [leg({ sport: 'NBA', market })], createdAt: at(daysAgo) });
const fb = (market: string, label: string, daysAgo: number) => bet({ label, legs: [leg({ sport: 'Football', market })], createdAt: at(daysAgo) });

const idx = buildIndex([
  nba('ML', 'blew the lead', 1),
  nba('ML', 'refs', 2),
  nba('ML', 'refs', 3),
  nba('pts', 'lost by one', 4),
  nba('pts', 'lost by one', 5),
  nba('pts', 'minutes cut', 6),
  fb('ML', 'var', 7),
  fb('ML', 'lost in injury time', 8),
]);
const labels = (sport: string, market: string, q = '') => suggest(idx, 'label', q, { sport, market, now: NOW, limit: 20 });

describe('BT-109 label suggestions', () => {
  it('NBA moneyline: used there (most used first), then the starters, then the other labels; no football label', () => {
    expect(labels('NBA', 'ML')).toEqual(['refs', 'blew the lead', 'buzzer beater', 'lost at the buzzer', 'lost in OT', 'won in OT', 'comeback', 'OBJECTIVELY HORRIBLE COACHING DECISION', 'UNDENIABLE BULLSHIT', 'Blowout', 'lost by one', 'minutes cut', 'var']);
  });

  it('Football moneyline: its own used labels and starters, no NBA starter', () => {
    const out = labels('Football', 'ml');
    expect(out.slice(0, 6)).toEqual(['var', 'lost in injury time', 'won in injury time', 'late equaliser', 'red card', 'penalty']);
    expect(out).not.toContain('buzzer beater');
    expect(out).not.toContain('blew the lead');
  });

  it('NBA points: no starter list, only the labels used on NBA points first, then the others', () => {
    const out = labels('NBA', 'pts');
    expect(out.slice(0, 2)).toEqual(['lost by one', 'minutes cut']);
    expect(out).not.toContain('buzzer beater');
    expect(out).not.toContain('lost in injury time');
    expect(out).toContain('refs');
  });

  it('a typed query narrows every group', () => {
    expect(labels('NBA', 'ML', 'ot')).toEqual(['lost in OT', 'won in OT']);
  });

  it('moneyline by the market name; the sport and market are the ones all legs share', () => {
    expect([isMoneyline('ML'), isMoneyline(' ml '), isMoneyline('Moneyline'), isMoneyline('pts')]).toEqual([true, true, true, false]);
    expect(starterLabels('Basketball', 'ML')).toContain('buzzer beater');
    expect(starterLabels('Tennis', 'ML')).toEqual([]);
    expect(labelContext([leg({ sport: 'NBA', market: 'ML' }), leg({ sport: 'nba', market: 'ml' })])).toEqual({ sport: 'nba', market: 'ml' });
    expect(labelContext([leg({ sport: 'NBA', market: 'ML' }), leg({ sport: 'NBA', market: 'pts' })])).toEqual({ sport: 'nba', market: '' });
  });

  it('starter labels come with their tone: winning green, losing red; a pick still wins and red is kept', () => {
    expect(toneOf({}, 'Buzzer beater')).toBe('positive');
    expect(toneOf({}, 'lost at the buzzer')).toBe('negative');
    expect(toneOf({}, 'won in injury time')).toBe('positive');
    const red = withTone({}, 'buzzer beater', 'negative');
    expect(red).toEqual({ 'buzzer beater': 'negative' });
    expect(toneOf(readLabelTones(red), 'buzzer beater')).toBe('negative');
    expect(withTone(red, 'buzzer beater', 'positive')).toEqual({});
  });
});
