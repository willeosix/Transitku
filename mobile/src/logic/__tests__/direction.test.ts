import { defaultDirection, directionsOf } from '../direction';
import { Corridor } from '../../types/transit';
import { stop } from './fixtures';

const k: Corridor = {
  id: 'k2',
  code: 'K2',
  name: 'K2',
  origin: 'Kota Baru',
  destination: 'Alun-Alun',
  fare: 4900,
  operating_hours: '',
  student_friendly: false,
  polyline: 'out',
  polyline_return: 'back',
};

describe('directions', () => {
  it('pairs each terminal with the line that runs towards it', () => {
    expect(directionsOf(k)).toEqual([
      { toward: 'Alun-Alun', polyline: 'out' },
      { toward: 'Kota Baru', polyline: 'back' },
    ]);
  });
  it('keeps the return direction without a line when the backend has none yet', () => {
    expect(directionsOf({ ...k, polyline_return: undefined })[1]).toEqual({ toward: 'Kota Baru', polyline: '' });
  });
  it('starts on the direction of the user shelter, else towards the destination', () => {
    const shelter = [stop({ id: 's', corridor: 'k2', toward: 'Kota Baru' })];
    expect(defaultDirection(k, shelter)).toBe('Kota Baru');
    expect(defaultDirection(k, [])).toBe('Alun-Alun');
    expect(defaultDirection(k, [stop({ id: 'x', corridor: 'k5', toward: 'Dago' })])).toBe('Alun-Alun');
  });
});
