import { TestBed } from '@angular/core/testing';

import { Poster } from './poster';

describe('Poster', () => {
  async function render(title: string, genres: string[] = []): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Poster);
    fixture.componentRef.setInput('title', title);
    fixture.componentRef.setInput('genres', genres);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the initials of the first two words and the first genre', async () => {
    const el = await render('The Matrix Reloaded', ['Action', 'Science Fiction']);
    expect(el.querySelector('.initials')?.textContent?.trim()).toBe('TM');
    expect(el.querySelector('.genre')?.textContent?.trim()).toBe('Action');
  });

  it('skips punctuation-only words', async () => {
    const el = await render('Alien - Covenant');
    expect(el.querySelector('.initials')?.textContent?.trim()).toBe('AC');
  });

  it('is hidden from screen readers (the card has the title as text)', async () => {
    const el = await render('Heat');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('.genre')).toBeNull();
  });

  it('shows the poster image (decorative, lazy) when there is a URL', async () => {
    const fixture = TestBed.createComponent(Poster);
    fixture.componentRef.setInput('title', 'The Matrix');
    fixture.componentRef.setInput('posterUrl', 'https://image.tmdb.org/t/p/w342/matrix.jpg');
    await fixture.whenStable();
    const img = (fixture.nativeElement as HTMLElement).querySelector('img')!;

    expect(img.getAttribute('src')).toBe('https://image.tmdb.org/t/p/w342/matrix.jpg');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect((fixture.nativeElement as HTMLElement).querySelector('.initials')).toBeNull();
  });

  it('falls back to the generated poster when the image fails, and retries for a new URL', async () => {
    const fixture = TestBed.createComponent(Poster);
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('title', 'The Matrix');
    fixture.componentRef.setInput('posterUrl', 'https://blocked.example/a.jpg');
    await fixture.whenStable();

    el.querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.initials')?.textContent?.trim()).toBe('TM');

    // Another movie (new URL): try the image again.
    fixture.componentRef.setInput('posterUrl', 'https://image.tmdb.org/t/p/w342/b.jpg');
    await fixture.whenStable();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('https://image.tmdb.org/t/p/w342/b.jpg');
  });

  it('gives the same genre the same color', async () => {
    const a = await render('Heat', ['Crime']);
    const b = await render('Se7en', ['Crime']);
    expect(a.style.getPropertyValue('--hue')).not.toBe('');
    expect(a.style.getPropertyValue('--hue')).toBe(b.style.getPropertyValue('--hue'));
  });
});
