import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Pager } from './pager';

describe('Pager', () => {
  async function render(page: number, totalPages: number): Promise<HTMLElement> {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Pager);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('totalPages', totalPages);
    fixture.componentRef.setInput('path', '/recommendations');
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('links to the previous and next pages', async () => {
    const el = await render(2, 3);
    const links = [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));

    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe('Pages');
    expect(el.textContent).toContain('Page 2 of 3');
    expect(links).toEqual(['/recommendations?page=1', '/recommendations?page=3']);
  });

  it('disables Previous on the first page and Next on the last', async () => {
    const el = await render(1, 1);
    const disabled = [...el.querySelectorAll('[aria-disabled="true"]')].map((s) => s.textContent?.trim());

    expect(el.querySelector('a')).toBeNull();
    expect(disabled).toEqual(['‹ Previous', 'Next ›']);
  });
});
