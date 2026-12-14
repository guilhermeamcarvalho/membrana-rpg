// Tutorial: o caminho de quem chega. Para jogar e para mestrar, o guia do Arquivo (ler) e o caso de
// treino (praticar na mesa, com as missões apontando onde clicar). No treino de jogador, um mestre
// automático conduz a história.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { tituloDaPagina, type PapelDoTreino } from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { linkDoArquivo } from '../../conteudo/link.ts';
import { Button, Icon, useToast, type NomeDoIcone } from '../../ui/index.ts';
import './tutorial.css';

interface Trilha {
  papel: PapelDoTreino;
  titulo: string;
  icone: NomeDoIcone;
  texto: string;
  /** O que o treino passa, em ordem. */
  treino: string[];
  guia: { secao: 'como-jogar' | 'como-mestrar'; rotulo: string };
  pratica: string;
}

const TRILHAS: Trilha[] = [
  {
    papel: 'jogador',
    titulo: 'Aprender a jogar',
    icone: 'user',
    texto:
      'Você joga com a Rita Paiva, uma investigadora pronta, e um mestre automático conduz a história da casa da Rua das Acácias.',
    treino: [
      'Abrir a ficha e falar com a mesa',
      'Andar pelo mapa e rolar o teste que o mestre pede',
      'Investigar, guardar uma pista e mostrá-la ao grupo',
      'Rolar a iniciativa, atacar e encerrar o turno',
    ],
    guia: { secao: 'como-jogar', rotulo: 'Ler o guia Como jogar' },
    pratica: 'Praticar como jogador',
  },
  {
    papel: 'mestre',
    titulo: 'Aprender a mestrar',
    icone: 'shield',
    texto:
      'Você conduz o mesmo caso, com dois investigadores prontos, a ameaça escondida e o Escudo montado.',
    treino: [
      'Abrir o Escudo e narrar a abertura',
      'Revelar o breu e mover os investigadores',
      'Pedir um teste e mostrar uma pista',
      'Revelar a ameaça, conduzir o combate e encerrá-lo',
    ],
    guia: { secao: 'como-mestrar', rotulo: 'Ler o guia Como mestrar' },
    pratica: 'Praticar como mestre',
  },
];

export function Tutorial() {
  const navigate = useNavigate();
  const avisos = useToast();
  /** O treino sendo criado (um por vez). */
  const [criando, setCriando] = useState<PapelDoTreino | null>(null);

  useEffect(() => {
    document.title = tituloDaPagina('Tutorial');
  }, []);

  async function praticar(papel: PapelDoTreino) {
    if (criando) return;
    setCriando(papel);
    try {
      const { campanhaId } = await pedir<{ campanhaId: string }>('/api/treino', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ papel }),
      });
      void navigate(`/campanhas/${campanhaId}/mesa`);
    } catch (erro) {
      setCriando(null);
      avisos.show({
        type: 'err',
        title: 'Não deu para abrir o treino',
        text: erro instanceof ErroDaApi ? erro.message : 'Confira a conexão e tente de novo.',
      });
    }
  }

  return (
    <div className="wrap col tutorial">
      <section className="col" style={{ gap: 6 }}>
        <h1 className="h1">Tutorial</h1>
        <span className="muted">
          Nunca jogou, ou é novo no Membrana? Leia o guia e depois pratique num caso pequeno e
          pronto, só seu: a mesa mostra o que fazer, passo a passo, e explica o porquê.
        </span>
      </section>

      <div className="tutorial-trilhas">
        {TRILHAS.map((t) => (
          <section key={t.papel} className="card" aria-labelledby={`tutorial-${t.papel}`}>
            <div className="card-h">
              <h2 id={`tutorial-${t.papel}`} className="lab">
                {t.titulo}
              </h2>
              <Icon name={t.icone} size="sm" />
            </div>
            <div className="card-b col" style={{ gap: 12 }}>
              <p className="small">{t.texto}</p>
              <div className="col" style={{ gap: 6 }}>
                <span className="small muted">No treino, você vai:</span>
                <ol className="small tutorial-passos">
                  {t.treino.map((passo) => (
                    <li key={passo}>{passo}</li>
                  ))}
                </ol>
              </div>
              <div className="row wrapx" style={{ gap: 8 }}>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Icon name="target" size="sm" />}
                  loading={criando === t.papel}
                  disabled={criando !== null && criando !== t.papel}
                  onClick={() => void praticar(t.papel)}
                >
                  {t.pratica}
                </Button>
                <Link className="btn sm" to={linkDoArquivo(t.guia.secao)}>
                  <Icon name="book" size="sm" />
                  {t.guia.rotulo}
                </Link>
              </div>
            </div>
          </section>
        ))}
      </div>

      <p className="small muted">
        Os treinos são feitos para a tela do computador: no celular, a mesa não mostra as missões.
        Sair do treino, no menu da mesa, apaga o caso; começar outro troca o anterior.
      </p>
    </div>
  );
}
