import { groupStopsByDirection, nearestStops, shelterStops } from '../stops';
import { line, otherSide, stop } from './fixtures';

describe('groupStopsByDirection', () => {
  it('splits a corridor into one ordered list per toward', () => {
    const mixed = [otherSide[1], line[1], otherSide[0], line[0]];
    const groups = groupStopsByDirection(mixed);
    expect(groups.map((g) => g.toward)).toEqual(['Kota Baru', 'Alun-Alun']);
    expect(groups[0].stops.map((s) => s.id)).toEqual(['b1', 'b2']);
    expect(groups[1].stops.map((s) => s.id)).toEqual(['a1', 'a2']);
  });
  it('returns no groups for no stops', () => {
    expect(groupStopsByDirection([])).toEqual([]);
  });
});

describe('nearestStops', () => {
  it('keeps both sides of the road as separate results', () => {
    const result = nearestStops([...line, ...otherSide], line[2], 2);
    expect(result.map((r) => r.stop.name)).toEqual(['Halte 3', 'Halte 3']);
    expect(new Set(result.map((r) => r.stop.toward)).size).toBe(2);
  });
});

describe('shelterStops', () => {
  it('adds same-name stops of other corridors but leaves out the opposite side of the anchor corridor', () => {
    const k4Near = stop({ id: 'k4a', corridor: 'K4', name: 'Halte 3', latitude: line[2].latitude + 0.0001 });
    const k4Far = stop({ id: 'k4b', corridor: 'K4', name: 'Halte 3', toward: 'Dago', latitude: line[2].latitude + 0.0009 });
    const result = shelterStops([...line, ...otherSide, k4Near, k4Far], line[2]);
    expect(result.map((s) => s.id)).toEqual(['a3', 'k4a']);
  });
  it('ignores stops with the same name that are far away', () => {
    const far = stop({ id: 'far', corridor: 'K4', name: 'Halte 3', latitude: line[2].latitude + 0.05 });
    expect(shelterStops([far, line[2]], line[2]).map((s) => s.id)).toEqual(['a3']);
  });
});
