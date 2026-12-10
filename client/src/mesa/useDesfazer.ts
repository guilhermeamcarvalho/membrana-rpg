// O Ctrl+Z do palco (issue 244) ligado à mesa: embrulha o `enviar` e grava na saída. Só o que o
// servidor aceitou entra na pilha; o desfazer manda o inverso pelo `enviar` de baixo, então não
// vira entrada nova. A pilha é desta pessoa e deste mapa: trocou de mapa, zera.
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ComandoDaMesa, RespostaDoComando, VisaoDaMesa } from '@membrana/shared';
import { empilhar, inverso, registrar, type Entrada } from './desfazer.ts';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

export interface ResultadoDoDesfazer {
  ok: boolean;
  /** Para o aviso: "Desfeito: movimento de Zumbi", ou por que não deu. */
  texto: string;
}

export function useDesfazer(visao: VisaoDaMesa | null, enviarDeBaixo: Enviar) {
  const [pilha, setPilha] = useState<Entrada[]>([]);
  const mapaId = visao?.mapa?.id ?? null;
  const [mapaDaPilha, setMapaDaPilha] = useState(mapaId);
  if (mapaId !== mapaDaPilha) {
    setMapaDaPilha(mapaId);
    setPilha([]);
  }
  // Os comandos leem a visão de agora, não a do render em que foram criados.
  const visaoAtual = useRef(visao);
  const pilhaAtual = useRef(pilha);
  useLayoutEffect(() => {
    visaoAtual.current = visao;
    pilhaAtual.current = pilha;
  }, [visao, pilha]);

  const enviar = useCallback<Enviar>(
    async (comando) => {
      const v = visaoAtual.current;
      const entrada = v ? registrar(comando, v) : null;
      const r = await enviarDeBaixo(comando);
      if (r.ok && entrada) setPilha((p) => empilhar(p, entrada));
      return r;
    },
    [enviarDeBaixo],
  );

  const desfazer = useCallback(async (): Promise<ResultadoDoDesfazer> => {
    const entrada = pilhaAtual.current.at(-1);
    const v = visaoAtual.current;
    if (!entrada || !v) return { ok: false, texto: 'Nada para desfazer.' };
    // Sai da pilha antes de mandar: um segundo Ctrl+Z rápido vai para a anterior.
    pilhaAtual.current = pilhaAtual.current.slice(0, -1);
    setPilha((p) => (p.at(-1) === entrada ? p.slice(0, -1) : p));
    const inv = inverso(entrada, v);
    if ('recusa' in inv) return { ok: false, texto: inv.recusa };
    const r = await enviarDeBaixo(inv.comando);
    return r.ok
      ? { ok: true, texto: `Desfeito: ${entrada.rotulo}` }
      : { ok: false, texto: r.motivo };
  }, [enviarDeBaixo]);

  return { enviar, desfazer, podeDesfazer: pilha.length > 0 };
}
