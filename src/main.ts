import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import type { Boot } from './world/world';

const canvas = document.getElementById('world') as HTMLCanvasElement | null;
const boot = (window as Window & { NeiverBoot?: Boot }).NeiverBoot;
if (canvas && boot && document.documentElement.classList.contains('gl')) {
  import('./world/world')
    .then((world) => world.start(canvas, boot))
    .catch((err) => {
      console.warn('La escena 3D no está disponible; se muestra la imagen fija.', err);
      boot.fail();
    });
}

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
