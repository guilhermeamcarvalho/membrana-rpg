// Ler e salvar as preferências do Perfil (4.18) de dentro de um componente. Salvar troca na hora
// (a tela não espera o servidor) e volta atrás se o servidor recusar.
import { useCallback } from 'react';
import { lerPreferencias, type Preferencias } from '@membrana/shared';
import { pedir } from './api.ts';
import { useMe, type Usuario } from './sessao.tsx';

export function usePreferencias(): {
  preferencias: Preferencias;
  salvar: (mudancas: Partial<Preferencias>) => Promise<void>;
} {
  const { sessao, atualizarUsuario } = useMe();
  const usuario = sessao.estado === 'logado' ? sessao.usuario : null;
  const preferencias = lerPreferencias(usuario?.preferencias);

  const salvar = useCallback(
    async (mudancas: Partial<Preferencias>) => {
      if (!usuario) return;
      const antes = usuario;
      atualizarUsuario({
        ...usuario,
        preferencias: { ...lerPreferencias(usuario.preferencias), ...mudancas },
      });
      try {
        const r = await pedir<{ usuario: Usuario }>('/api/perfil', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ preferencias: mudancas }),
        });
        atualizarUsuario(r.usuario);
      } catch (erro) {
        atualizarUsuario(antes);
        throw erro;
      }
    },
    [usuario, atualizarUsuario],
  );

  return { preferencias, salvar };
}
