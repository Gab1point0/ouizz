import { describe, expect, it } from 'vitest';
import { imageLink } from './image';

describe('imageLink', () => {
  it('transforme une page Giphy en lien direct vers le GIF', () => {
    expect(imageLink('https://giphy.com/gifs/cat-funny-JIX9t2j0ZTN9S')).toBe('https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif');
    expect(imageLink('giphy.com/gifs/JIX9t2j0ZTN9S')).toBe('https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif');
    expect(imageLink('https://giphy.com/embed/JIX9t2j0ZTN9S')).toBe('https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif');
  });
  it('garde les liens directs tels quels', () => {
    expect(imageLink(' https://media.tenor.com/abc/x.gif ')).toBe('https://media.tenor.com/abc/x.gif');
    expect(imageLink('https://media.giphy.com/media/ID/giphy.gif')).toBe('https://media.giphy.com/media/ID/giphy.gif');
    expect(imageLink('exemple.fr/a.png')).toBe('https://exemple.fr/a.png');
  });
});
