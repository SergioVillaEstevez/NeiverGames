import { afterNextRender, Component, DestroyRef, inject, signal } from '@angular/core';

@Component({
  selector: 'app-site-header',
  templateUrl: './site-header.html',
  styleUrl: './site-header.css',
})
export class SiteHeader {
  private readonly destroyRef = inject(DestroyRef);

  protected readonly menuOpen = signal(false);

  constructor() {
    afterNextRender(() => {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          this.menuOpen.set(false);
        }
      };

      window.addEventListener('keydown', onKey);

      this.destroyRef.onDestroy(() => {
        window.removeEventListener('keydown', onKey);
      });
    });
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }
}
