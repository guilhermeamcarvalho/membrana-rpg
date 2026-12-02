// A barra de baixo da mesa no celular (4.15, artboards Celular · 10 e M-Mesa-Mestre). Cinco abas:
// o jogador tem Mapa, Ficha, Teste, Pistas e Chat; o mestre, Mapa, Controle, Guia, Pistas e Chat.
// A barra fica fora do palco, no fluxo da página: nada que abre por cima do mapa a cobre.
import { cx, Icon, type NomeDoIcone } from '../../ui/index.ts';

export type AbaDoCelular = 'mapa' | 'ficha' | 'teste' | 'controle' | 'guia' | 'pistas' | 'chat';

interface ItemDaBarra {
  id: AbaDoCelular;
  rotulo: string;
  icone: NomeDoIcone;
}

const DO_JOGADOR: ItemDaBarra[] = [
  { id: 'mapa', rotulo: 'Mapa', icone: 'map' },
  { id: 'ficha', rotulo: 'Ficha', icone: 'user' },
  { id: 'teste', rotulo: 'Teste', icone: 'dice' },
  { id: 'pistas', rotulo: 'Pistas', icone: 'clue' },
  { id: 'chat', rotulo: 'Chat', icone: 'chat' },
];

const DO_MESTRE: ItemDaBarra[] = [
  { id: 'mapa', rotulo: 'Mapa', icone: 'map' },
  { id: 'controle', rotulo: 'Controle', icone: 'shield' },
  { id: 'guia', rotulo: 'Guia', icone: 'book' },
  { id: 'pistas', rotulo: 'Pistas', icone: 'clue' },
  { id: 'chat', rotulo: 'Chat', icone: 'chat' },
];

export function abasDoCelular(mestre: boolean): readonly ItemDaBarra[] {
  return mestre ? DO_MESTRE : DO_JOGADOR;
}

export function BarraDaMesa({
  mestre,
  aba,
  aoTrocar,
  novosNoChat,
}: {
  mestre: boolean;
  aba: AbaDoCelular;
  aoTrocar: (aba: AbaDoCelular) => void;
  novosNoChat: number;
}) {
  return (
    <nav className="mesa-barra-celular" aria-label="Mesa">
      {abasDoCelular(mestre).map((item) => {
        const contagem = item.id === 'chat' ? novosNoChat : 0;
        return (
          <button
            key={item.id}
            type="button"
            className={cx(aba === item.id && 'on')}
            aria-pressed={aba === item.id}
            aria-label={contagem > 0 ? `${item.rotulo}, ${String(contagem)} novas` : item.rotulo}
            onClick={() => {
              aoTrocar(item.id);
            }}
          >
            <span className="mesa-barra-icone">
              <Icon name={item.icone} />
              {contagem > 0 && (
                <span className="mesa-barra-contagem" aria-hidden="true">
                  {contagem > 9 ? '9+' : contagem}
                </span>
              )}
            </span>
            {item.rotulo}
          </button>
        );
      })}
    </nav>
  );
}
