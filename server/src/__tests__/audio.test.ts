import { decodeAudio } from '../lib/audio';

describe('decodeAudio', () => {
  test('reads the json format', () => {
    expect(decodeAudio('{"url":"/uploads/a.webm","duration":7.4}')).toEqual({
      url: '/uploads/a.webm',
      duration: 7.4,
    });
  });

  test('falls back to the legacy plain-url format', () => {
    expect(decodeAudio('/uploads/lama.webm')).toEqual({ url: '/uploads/lama.webm', duration: 0 });
  });

  test('rejects a url outside /uploads', () => {
    expect(decodeAudio('{"url":"https://jahat.example.com/a.webm","duration":3}')).toBeNull();
    expect(decodeAudio('javascript:alert(1)')).toBeNull();
  });

  test('rejects an absurd duration', () => {
    expect(decodeAudio('{"url":"/uploads/a.webm","duration":99999}')).toBeNull();
  });

  test('rejects garbage', () => {
    expect(decodeAudio('bukan json')).toBeNull();
    expect(decodeAudio('')).toBeNull();
  });
});
