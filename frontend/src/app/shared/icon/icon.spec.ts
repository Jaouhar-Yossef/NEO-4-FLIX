import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Icon, IconName } from './icon';

@Component({
  imports: [Icon],
  template: `<app-icon [name]="name" />`,
})
class Host {
  name: IconName = 'share';
}

describe('Icon', () => {
  async function render(name: IconName): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name = name;
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders a decorative SVG, hidden from screen readers', async () => {
    const svg = (await render('share')).querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('path').length).toBe(3);
  });

  it('draws the paths in the SVG namespace (inside @switch)', async () => {
    const path = (await render('trash')).querySelector('path')!;
    expect(path.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });

  it('fills the bookmark only for bookmark-filled', async () => {
    expect((await render('bookmark')).querySelector('path')?.getAttribute('fill')).toBeNull();
    TestBed.resetTestingModule();
    expect((await render('bookmark-filled')).querySelector('path')?.getAttribute('fill')).toBe('currentColor');
  });
});
