import { formatCredits, formatDuration, formatUnits, tierName } from './format';

describe('formatDuration', () => {
  it('reads a tick as the minute it is', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(45)).toBe('45m');
  });

  it('breaks an hour out once there is one', () => {
    expect(formatDuration(60)).toBe('1h 00m');
    expect(formatDuration(125)).toBe('2h 05m');
  });

  it('breaks a day out once there is one', () => {
    expect(formatDuration(1_440)).toBe('1d 00h');
    expect(formatDuration(4_500)).toBe('3d 03h');
  });

  it('floors the sub-tick precision a completion time carries', () => {
    expect(formatDuration(47.3)).toBe('47m');
  });

  it('says so when there is no completion inside the horizon', () => {
    expect(formatDuration(null)).toBe('—');
  });
});

describe('tierName', () => {
  it('uses the vocabulary, not the tier key', () => {
    expect(tierName('local')).toBe('Local Stock');
    expect(tierName('network')).toBe('Network Supply');
    expect(tierName('market')).toBe('Open Market');
  });

  it('reads an unsourced line as none rather than blank', () => {
    expect(tierName(null)).toBe('—');
  });
});

describe('formatCredits', () => {
  it('groups thousands and drops fractions of a Credit', () => {
    expect(formatCredits(0)).toBe('0 Cr');
    expect(formatCredits(3_299_280)).toBe('3,299,280 Cr');
    expect(formatCredits(1_234.7)).toBe('1,235 Cr');
  });
});

describe('formatUnits', () => {
  it('keeps one decimal only when the amount has one', () => {
    expect(formatUnits(12)).toBe('12');
    expect(formatUnits(1.5)).toBe('1.5');
    expect(formatUnits(0.6)).toBe('0.6');
    expect(formatUnits(2_400)).toBe('2,400');
  });
});
