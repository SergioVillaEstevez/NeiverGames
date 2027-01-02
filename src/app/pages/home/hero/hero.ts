import { afterNextRender, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { HeroGame } from './hero-game';

@Component({
  selector: 'app-hero',
  templateUrl: './hero.html',
})
export class Hero {
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly kaiju = viewChild.required<ElementRef<HTMLElement>>('kaiju');
  private readonly kaijuFace = viewChild.required<ElementRef<HTMLElement>>('kaijuFace');
  private readonly pupils = viewChild.required<ElementRef<SVGGElement>>('pupils');
  private readonly hen = viewChild.required<ElementRef<HTMLElement>>('hen');
  private readonly boxer = viewChild.required<ElementRef<HTMLElement>>('boxer');
  private readonly caption = viewChild.required<ElementRef<HTMLElement>>('caption');

  protected readonly score = signal('00000');
  protected readonly power = signal(1);
  protected readonly paused = signal(false);
  private game?: HeroGame;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(async () => {
      const game = new HeroGame({
        stage: this.stage().nativeElement,
        canvas: this.canvas().nativeElement,
        kaiju: this.kaiju().nativeElement,
        kaijuFace: this.kaijuFace().nativeElement,
        pupils: this.pupils().nativeElement,
        hen: this.hen().nativeElement,
        boxer: this.boxer().nativeElement,
        caption: this.caption().nativeElement,
        onScore: (score) => this.score.set(String(score).padStart(5, '0')),
        onPower: (power) => this.power.set(power),
      });
      this.game = game;
      const begin = () => game.start();
      destroyRef.onDestroy(() => {
        window.removeEventListener('neiver:reveal', begin);
        game.destroy();
      });

      await game.init();
      (window as unknown as { NeiverHeroReady: boolean }).NeiverHeroReady = true;
      window.dispatchEvent(new Event('neiver:art'));

      const root = document.documentElement.classList;
      if (root.contains('boot-on') && !root.contains('boot-leaving')) {
        window.addEventListener('neiver:reveal', begin, { once: true });
      } else {
        begin();
      }
    });
  }

  protected togglePause(): void {
    this.paused.set(this.game?.togglePause() ?? false);
  }
}
