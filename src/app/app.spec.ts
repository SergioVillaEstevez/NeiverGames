import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideZonelessChangeDetection(), provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the studio brand and featured game', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    fixture.detectChanges();
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const heading = compiled.querySelector('h1');

    expect(compiled.textContent).toContain('NeiverGames');
    expect(compiled.textContent).toContain('Nuck-Online');
    expect(heading?.textContent).toContain('Neiver');
    const hero = compiled.querySelector('.hero');
    expect(hero?.textContent).toContain('Estudio de videojuegos');
    expect(hero?.textContent).not.toMatch(/dados|cartas|fichas/i);
    expect(hero?.querySelectorAll('.scene').length).toBe(4);
    const play = compiled.querySelector('a[href="https://nuck-online.netlify.app/"]');
    expect(play).toBeTruthy();
    expect(compiled.textContent).not.toContain('próximamente');
  });
});
