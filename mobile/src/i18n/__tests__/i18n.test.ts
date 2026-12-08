import { en } from '../en';
import { id } from '../id';
import { interpolate } from '../interpolate';

describe('i18n', () => {
  it('has an English string for every Indonesian key', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  });
  it('fills placeholders and leaves unknown ones visible', () => {
    expect(interpolate('{n} bus live', { n: 3 })).toBe('3 bus live');
    expect(interpolate('{a} {b}', { a: 'x' })).toBe('x {b}');
  });
  it('uses no middle dot separators in any string', () => {
    for (const text of [...Object.values(id), ...Object.values(en)]) {
      expect(text).not.toContain('\u00B7');
    }
  });
});
