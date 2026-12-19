import { describe, expect, it } from 'vitest';
import { formatInr, formatUptime } from '../../src/lib/formatters.js';

describe('src/lib/formatters', () => {
  it('formats INR prices cleanly without decimals', () => {
    expect(formatInr(80)).toBe('₹80');
    expect(formatInr(1250)).toBe('₹1,250');
    expect(formatInr(-10)).toBe('₹0');
    expect(formatInr('invalid')).toBe('₹0');
  });

  it('formats server uptime across seconds, minutes, and hours', () => {
    expect(formatUptime(42)).toBe('42s');
    expect(formatUptime(125)).toBe('2m 5s');
    expect(formatUptime(3665)).toBe('1h 1m');
  });
});
