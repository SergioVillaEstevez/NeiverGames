describe('Pixel loading screen', () => {
  const root = document.documentElement;

  function mountBoot(): HTMLElement {
    root.classList.add('boot-on');
    root.classList.remove('boot-done', 'world-ready');
    window.neiverBootAt = performance.now();

    const fixture = document.createElement('div');
    fixture.id = 'boot-fixture';
    fixture.innerHTML = `
      <div id="boot-screen" tabindex="-1">
        <div class="boot-world"></div>
        <i data-pip></i><i data-pip></i><i data-pip></i><i data-pip></i>
      </div>
      <app-root><div data-pixel-world style="width: 480px; height: 300px"></div><main id="contenido"></main></app-root>
    `;
    document.body.appendChild(fixture);
    return fixture;
  }

  async function loadWorldScript(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/pixel-world.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('pixel-world.js failed to load'));
      document.getElementById('boot-fixture')?.appendChild(script);
    });
  }

  afterEach(() => {
    window.NeiverWorld?.pause(true);
    delete window.NeiverWorld;
    document.getElementById('boot-fixture')?.remove();
    root.classList.remove('boot-on', 'boot-done', 'world-ready');
  });

  it('hands the world to the page as soon as it is skipped', async () => {
    const fixture = mountBoot();
    await loadWorldScript();
    const screen = fixture.querySelector<HTMLElement>('#boot-screen')!;
    expect(screen.querySelector('canvas')).toBeTruthy();
    expect(fixture.querySelector('app-root')?.hasAttribute('inert')).toBeTrue();

    screen.click();

    expect(root.classList.contains('boot-on')).toBeFalse();
    expect(root.classList.contains('boot-done')).toBeTrue();
    expect(screen.hidden).toBeTrue();
    expect(fixture.querySelector('app-root')?.hasAttribute('inert')).toBeFalse();
    expect(fixture.querySelector('[data-pixel-world] canvas')).toBeTruthy();
  });

  it('always ends by itself before the hard maximum', async () => {
    const fixture = mountBoot();
    await loadWorldScript();
    await new Promise((resolve) => setTimeout(resolve, 4400));

    expect(root.classList.contains('boot-done')).toBeTrue();
    expect(fixture.querySelector('[data-pixel-world] canvas')).toBeTruthy();
  }, 8000);
});
