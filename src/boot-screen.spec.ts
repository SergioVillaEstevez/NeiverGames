describe('Boot screen', () => {
  function mountBoot(): void {
    document.documentElement.classList.add('boot-on');
    document.documentElement.classList.remove('boot-done', 'gl', 'still', 'world-live');
    document.getElementById('boot-screen')?.remove();

    const screen = document.createElement('div');
    screen.id = 'boot-screen';
    screen.tabIndex = -1;
    screen.innerHTML = `
      <div id="boot-meter" role="progressbar" aria-valuenow="0"><span id="boot-bar"></span></div>
      <p id="boot-status">Cargando</p>
    `;
    document.body.appendChild(screen);

    if (!document.getElementById('contenido')) {
      const main = document.createElement('main');
      main.id = 'contenido';
      document.body.appendChild(main);
    }
  }

  async function loadBootScript(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/boot-screen.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('boot-screen.js failed to load'));
      document.body.appendChild(script);
    });
  }

  afterEach(() => {
    document.getElementById('boot-screen')?.remove();
    document.documentElement.classList.remove('boot-on', 'boot-done', 'gl', 'still', 'world-live');
    document.querySelectorAll('script[src="/boot-screen.js"]').forEach((node) => node.remove());
    delete (window as Window & { NeiverBoot?: unknown }).NeiverBoot;
  });

  it('goes away after skip', async () => {
    mountBoot();
    await loadBootScript();

    const screen = document.getElementById('boot-screen');
    expect(screen).toBeTruthy();
    expect(document.documentElement.classList.contains('boot-on')).toBeTrue();

    screen?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(document.documentElement.classList.contains('boot-on')).toBeFalse();
    expect(document.documentElement.classList.contains('boot-done')).toBeTrue();
    expect(document.getElementById('boot-screen')?.hidden).toBeTrue();
  });
});
