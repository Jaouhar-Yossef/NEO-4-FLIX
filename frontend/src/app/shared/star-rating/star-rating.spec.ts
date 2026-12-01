import { TestBed } from '@angular/core/testing';

import { StarRating } from './star-rating';

describe('StarRating', () => {
  async function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(StarRating);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('display: shows the value and count as text, stars hidden from screen readers', async () => {
    const { el } = await render({ value: 4.333, count: 12 });
    expect(el.textContent).toContain('4.3/5');
    expect(el.textContent).toContain('(12 ratings)');
    expect(el.querySelector('.stars')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelectorAll('.stars .on').length).toBe(4);
    expect(el.querySelector('button')).toBeNull();
  });

  it('display: singular "rating" and no count when none is given', async () => {
    expect((await render({ value: 5, count: 1 })).el.textContent).toContain('(1 rating)');
    const { el } = await render({ value: 3 });
    expect(el.textContent).toContain('3/5');
    expect(el.textContent).not.toContain('(');
  });

  it('display: "Not rated yet" without a value', async () => {
    const { el } = await render({ value: null });
    expect(el.textContent).toContain('Not rated yet');
  });

  it('interactive: 5 labelled buttons, the current one pressed', async () => {
    const { el } = await render({ interactive: true, value: 3 });
    const buttons = [...el.querySelectorAll('button')];

    expect(el.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Rate this movie from 1 to 5');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      '1 out of 5', '2 out of 5', '3 out of 5', '4 out of 5', '5 out of 5',
    ]);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false', 'false']);
    expect(buttons.filter((b) => b.classList.contains('on')).length).toBe(3);
  });

  it('interactive: emits the clicked value; disabled blocks clicks', async () => {
    const { fixture, el } = await render({ interactive: true });
    const rated: number[] = [];
    fixture.componentInstance.rate.subscribe((n) => rated.push(n));

    el.querySelectorAll('button')[3].click();
    expect(rated).toEqual([4]);

    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    expect([...el.querySelectorAll('button')].every((b) => b.disabled)).toBe(true);
  });
});
