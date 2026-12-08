import { fitWithin } from '../photo';

describe('fitWithin', () => {
  it('shrinks the longest side and keeps the other free', () => {
    expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280 });
    expect(fitWithin(3000, 4000, 1280)).toEqual({ height: 1280 });
  });
  it('leaves a photo that already fits alone', () => {
    expect(fitWithin(1280, 960, 1280)).toBeNull();
    expect(fitWithin(0, 0, 1280)).toBeNull();
  });
});
