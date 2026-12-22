// A moldura da gaveta sobre a mesa (issue 246): o cabeçalho com o título e o fechar, e o corpo que
// rola.
import type { ReactNode } from 'react';
import { Button, Icon } from '../ui/index.ts';

export function GavetaDaMesa({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  return (
    <aside className="mesa-gaveta" aria-label={titulo}>
      <div className="mesa-gaveta-h">
        <h2 className="h3">{titulo}</h2>
        <div className="mesa-gaveta-acoes">
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon name="close" size="sm" />}
            aria-label={`Fechar ${titulo}`}
            onClick={aoFechar}
          />
        </div>
      </div>
      <div className="mesa-gaveta-b">{children}</div>
    </aside>
  );
}
