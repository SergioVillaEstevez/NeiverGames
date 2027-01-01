import { afterNextRender, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';

interface PixelWorld {
  mount(host: HTMLElement): void;
  go(index: number): void;
  pause(paused: boolean): void;
  world(): number;
}

declare global {
  interface Window {
    NeiverWorld?: PixelWorld;
    neiverBootAt?: number;
  }
}

/**
 * Frame for the pixel world drawn by `public/pixel-world.js`.
 * That script owns the canvas and moves it here when the loading run ends, so hydration is skipped.
 */
@Component({
  selector: 'app-pixel-hero',
  templateUrl: './pixel-hero.html',
  host: { ngSkipHydration: 'true' },
})
export class PixelHero {
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly destroyRef = inject(DestroyRef);

  protected readonly scenes = [
    { id: 'jungle', name: 'Selva' },
    { id: 'dungeon', name: 'Mazmorra' },
    { id: 'space', name: 'Espacio' },
    { id: 'city', name: 'Ciudad' },
  ];
  protected readonly world = signal(0);
  protected readonly gems = signal(0);
  protected readonly paused = signal(false);

  constructor() {
    afterNextRender(() => {
      const onWorld = (event: Event) => this.world.set((event as CustomEvent<number>).detail);
      const onGems = (event: Event) => this.gems.set((event as CustomEvent<number>).detail);
      window.addEventListener('neiver:world', onWorld);
      window.addEventListener('neiver:gems', onGems);
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('neiver:world', onWorld);
        window.removeEventListener('neiver:gems', onGems);
      });

      this.paused.set(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      this.world.set(window.NeiverWorld?.world() ?? 0);
      window.NeiverWorld?.mount(this.stage().nativeElement);
    });
  }

  protected go(index: number): void {
    window.NeiverWorld?.go(index);
  }

  protected togglePause(): void {
    this.paused.update((paused) => !paused);
    window.NeiverWorld?.pause(this.paused());
  }
}
