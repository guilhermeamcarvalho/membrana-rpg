// Acompanha, quadro a quadro, algo que só o layout sabe (onde um botão está, onde o token foi
// parar com o zoom): mede de novo a cada quadro e só renderiza quando o valor muda.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export function useAcompanhar<T>(medir: () => T, igual: (a: T, b: T) => boolean): T {
  const [valor, setValor] = useState(medir);
  const atual = useRef({ medir, igual, valor });
  // A medida mais nova (ela fecha sobre as props) vale a partir do próximo quadro.
  useLayoutEffect(() => {
    atual.current.medir = medir;
    atual.current.igual = igual;
  });

  useEffect(() => {
    let quadro = 0;
    const passo = () => {
      const novo = atual.current.medir();
      if (!atual.current.igual(novo, atual.current.valor)) {
        atual.current.valor = novo;
        setValor(novo);
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => {
      cancelAnimationFrame(quadro);
    };
  }, []);

  return valor;
}
