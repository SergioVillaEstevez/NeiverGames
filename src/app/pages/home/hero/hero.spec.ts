import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Hero } from './hero';

const until = async (ready: () => boolean) => {
  for (let i = 0; i < 100 && !ready(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return ready();
};

describe('Hero', () => {
  it('scores when the visitor shoots the name', async () => {
    document.documentElement.classList.remove('boot-on');
    await TestBed.configureTestingModule({
      imports: [Hero],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    const fixture = TestBed.createComponent(Hero);
    fixture.detectChanges();
    const hero = fixture.nativeElement as HTMLElement;
    const stage = hero.querySelector<HTMLElement>('.hero')!;
    stage.scrollIntoView({ behavior: 'instant' });

    expect(await until(() => stage.classList.contains('is-live'))).toBeTrue();
    expect(hero.querySelector('.score')?.textContent).toBe('00000');

    const box = stage.getBoundingClientRect();
    const fire = () =>
      stage.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', clientX: box.left + box.width * 0.25, clientY: box.top + 130 }),
      );
    fire();

    expect(await until(() => hero.querySelector('.score')?.textContent !== '00000')).toBeTrue();
  });
});
