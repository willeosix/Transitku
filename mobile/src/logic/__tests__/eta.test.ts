import { StopArrival } from '../../types/transit';
import { mergeArrivals, nextLessCrowded } from '../eta';
import { line, otherSide, vehicle } from './fixtures';

function item(vehicle_id: string, eta_min: number, stops_away = 1): StopArrival {
  return {
    vehicle_id,
    plate_number: vehicle_id,
    eta_min,
    stops_away,
    estimate: true,
    crowd_status: 'GREEN',
    load_factor: 10,
    vehicle_updated: '2026-12-07 12:00:00.000Z',
  };
}

describe('mergeArrivals', () => {
  it('orders buses soonest first using the server ETA', () => {
    const buses = [vehicle({ id: 'late' }), vehicle({ id: 'soon' })];
    const result = mergeArrivals([{ stop: line[2], items: [item('late', 9), item('soon', 3)] }], buses);
    expect(result.map((a) => [a.vehicle.id, a.minutes])).toEqual([
      ['soon', 3],
      ['late', 9],
    ]);
  });

  it('leaves out an off-route bus even when an older server still lists it', () => {
    const buses = [vehicle({ id: 'depot', off_route: true }), vehicle({ id: 'soon' })];
    const result = mergeArrivals([{ stop: line[2], items: [item('depot', 2), item('soon', 3)] }], buses);
    expect(result.map((a) => a.vehicle.id)).toEqual(['soon']);
  });

  it('keeps the soonest arrival when a bus comes to two stops of the shelter', () => {
    const buses = [vehicle({ id: 'v' })];
    const result = mergeArrivals(
      [
        { stop: line[2], items: [item('v', 7)] },
        { stop: otherSide[2], items: [item('v', 4)] },
      ],
      buses
    );
    expect(result).toHaveLength(1);
    expect(result[0].minutes).toBe(4);
    expect(result[0].stop.id).toBe(otherSide[2].id);
  });

  it('leaves out buses that are not in the live list yet', () => {
    const result = mergeArrivals([{ stop: line[2], items: [item('gone', 2)] }], [vehicle({ id: 'other' })]);
    expect(result).toEqual([]);
  });

  it('breaks ETA ties by the number of stops away', () => {
    const buses = [vehicle({ id: 'far' }), vehicle({ id: 'near' })];
    const result = mergeArrivals([{ stop: line[2], items: [item('far', 5, 4), item('near', 5, 2)] }], buses);
    expect(result.map((a) => a.vehicle.id)).toEqual(['near', 'far']);
  });

  it('returns an empty list when no synced bus is coming', () => {
    expect(mergeArrivals([{ stop: line[2], items: [] }], [vehicle({ id: 'v' })])).toEqual([]);
  });
});

describe('nextLessCrowded', () => {
  const buses = [
    vehicle({ id: 'full', crowd_status: 'RED' }),
    vehicle({ id: 'alsofull', crowd_status: 'RED' }),
    vehicle({ id: 'ok', crowd_status: 'YELLOW' }),
  ];

  it('suggests the first later bus that is not full, with the gap', () => {
    const arrivals = mergeArrivals(
      [{ stop: line[2], items: [item('full', 2), item('alsofull', 4), item('ok', 7)] }],
      buses
    );
    const advice = nextLessCrowded(arrivals);
    expect(advice?.first.vehicle.id).toBe('full');
    expect(advice?.next.vehicle.id).toBe('ok');
    expect(advice?.gapMin).toBe(5);
  });

  it('gives no advice when the first bus is not full', () => {
    const arrivals = mergeArrivals([{ stop: line[2], items: [item('ok', 2), item('full', 4)] }], buses);
    expect(nextLessCrowded(arrivals)).toBeNull();
  });

  it('uses the given level so a rider report can mark a bus as full', () => {
    const arrivals = mergeArrivals([{ stop: line[2], items: [item('ok', 2), item('full', 4)] }], buses);
    const reported = nextLessCrowded(arrivals, (v) => (v.id === 'ok' ? 'RED' : 'GREEN'));
    expect(reported?.first.vehicle.id).toBe('ok');
    expect(reported?.next.vehicle.id).toBe('full');
    expect(reported?.gapMin).toBe(2);
  });
});
