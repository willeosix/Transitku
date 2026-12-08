import { crowdLevel, crowdLevelFromLoad, hasKnownEta, sortByEta } from '../vehicles';
import { vehicle } from './fixtures';

describe('hasKnownEta', () => {
  it('treats a bus without next_stop as unknown even when its eta is 0', () => {
    expect(hasKnownEta(vehicle({ id: 'v', next_stop: '', eta_next_stop_min: 0 }))).toBe(false);
  });
  it('treats 0 minutes with a next_stop as a real eta', () => {
    expect(hasKnownEta(vehicle({ id: 'v', next_stop: 's1', eta_next_stop_min: 0 }))).toBe(true);
  });
});

describe('sortByEta', () => {
  it('puts buses without next_stop last instead of first', () => {
    const sorted = sortByEta([
      vehicle({ id: 'unknown', next_stop: '', eta_next_stop_min: 0 }),
      vehicle({ id: 'late', next_stop: 's', eta_next_stop_min: 9 }),
      vehicle({ id: 'soon', next_stop: 's', eta_next_stop_min: 2 }),
    ]);
    expect(sorted.map((v) => v.id)).toEqual(['soon', 'late', 'unknown']);
  });
  it('keeps the original order among buses with unknown eta', () => {
    const sorted = sortByEta([
      vehicle({ id: 'x', next_stop: '' }),
      vehicle({ id: 'y', next_stop: '' }),
    ]);
    expect(sorted.map((v) => v.id)).toEqual(['x', 'y']);
  });
  it('does not change the input array', () => {
    const input = [vehicle({ id: 'b', next_stop: 's', eta_next_stop_min: 5 }), vehicle({ id: 'a', next_stop: 's', eta_next_stop_min: 1 })];
    sortByEta(input);
    expect(input.map((v) => v.id)).toEqual(['b', 'a']);
  });
});

describe('crowdLevel', () => {
  it('uses the thresholds from the brief: under 50 green, 50 to 80 yellow, over 80 red', () => {
    expect(crowdLevelFromLoad(49)).toBe('GREEN');
    expect(crowdLevelFromLoad(50)).toBe('YELLOW');
    expect(crowdLevelFromLoad(80)).toBe('YELLOW');
    expect(crowdLevelFromLoad(81)).toBe('RED');
  });
  it('prefers the server status and falls back to the load factor when it is empty', () => {
    expect(crowdLevel({ crowd_status: 'RED', load_factor: 10 })).toBe('RED');
    expect(crowdLevel({ crowd_status: '' as never, load_factor: 90 })).toBe('RED');
  });
});
