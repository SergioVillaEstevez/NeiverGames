import { Component } from '@angular/core';
import { PixelHero } from './pixel-hero/pixel-hero';

export interface Project {
  id: string;
  title: string;
  kind: string;
  summary: string;
  playUrl: string;
}

@Component({
  selector: 'app-home',
  imports: [PixelHero],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly projects: Project[] = [
    {
      id: 'nuck-online',
      title: 'Nuck-Online',
      kind: 'Duelo de dados 3×3',
      summary:
        'Multiplica tus dados y rompe los del rival. Tiras, colocas en una de las tres columnas de tu tablero y, si enfrente hay la misma cara, se la quitas. Cuando se llenan los dos tableros, gana quien sume más.',
      playUrl: 'https://nuck-online.netlify.app/',
    },
  ];

  protected readonly rules = [
    {
      title: 'Tira y coloca',
      text: 'Toca o desliza el dado para tirarlo. Luego colócalo en una columna de tu tablero. Hay tres columnas y en cada una caben tres dados.',
    },
    {
      title: 'Las iguales multiplican',
      text: 'La misma cara en la misma columna vale más. Dos 4 no suman 8: cada uno vale 4×2, así que la columna suma 16. Con tres iguales, el triple.',
    },
    {
      title: 'Rompes al rival',
      text: 'Si el rival tiene esa cara en la misma columna, se la quitas. Esos dados dejan de puntuar.',
    },
    {
      title: 'Gana la suma',
      text: 'Cuando los dos tableros se llenan, gana quien sume más. El rival juega en el tablero de arriba.',
    },
  ];

  protected readonly modes = [
    { title: 'Partida local', text: 'Contra la IA: clásica, con efectos o aleatoria.' },
    { title: 'Online', text: 'Busca un rival al azar o juega con un amigo pasando un código.' },
    { title: 'Torneo', text: 'Una partida por ronda, de octavos a la final. La final corona al campeón.' },
    { title: 'Clasificatorio', text: 'Contra la máquina. Arena 1 es La Recreativa; después llega Templo de Roma.' },
  ];
}
