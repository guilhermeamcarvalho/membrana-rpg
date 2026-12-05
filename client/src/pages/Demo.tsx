// /demo: entra com uma das duas contas de teste já cadastradas (Mestre ou Jogador)
// num caso pronto, tanto em localhost quanto hospedado.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { tituloDaPagina } from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { useMe } from '../auth/sessao.tsx';
import { Banner, Button, Card, Icon, Marca, Note, Skeleton, Tag, useToast } from '../ui/index.ts';
import { TelaDeAcesso } from './acesso/comum.tsx';

interface ContaDemoCliente {
  chave: 'mestre' | 'jogador';
  nome: string;
  email: string;
  senha: string;
  papel: 'mestre' | 'jogador';
  descricao: string;
}

interface RespostaDemo {
  habilitado: boolean;
  campanhaId: string;
  contas: ContaDemoCliente[];
}

type EstadoDemo =
  | { tipo: 'carregando' }
  | { tipo: 'desligada' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'pronto'; dados: RespostaDemo };

export function Demo() {
  const navigate = useNavigate();
  const avisos = useToast();
  const { sessao, recarregar } = useMe();
  const [estado, setEstado] = useState<EstadoDemo>({ tipo: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const [entrando, setEntrando] = useState<'mestre' | 'jogador' | null>(null);
  const [resetando, setResetando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  useEffect(() => {
    document.title = tituloDaPagina('Demo');
    let ativo = true;
    pedir<RespostaDemo>('/api/auth/demo')
      .then((dados) => {
        if (ativo) setEstado({ tipo: 'pronto', dados });
      })
      .catch((erro: unknown) => {
        if (!ativo) return;
        if (erro instanceof ErroDaApi && erro.status === 404) {
          setEstado({ tipo: 'desligada' });
          return;
        }
        setEstado({
          tipo: 'erro',
          mensagem: erro instanceof ErroDaApi ? erro.message : 'Não deu para carregar o modo demo.',
        });
      });
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  async function entrarComo(conta: 'mestre' | 'jogador') {
    if (entrando || resetando) return;
    setEntrando(conta);
    setErroAcao(null);
    try {
      const resposta = await pedir<{ campanhaId: string }>('/api/auth/demo', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ conta, manter: true }),
      });
      await recarregar();
      void navigate(`/casos/${resposta.campanhaId}`);
    } catch (erro) {
      setErroAcao(erro instanceof ErroDaApi ? erro.message : 'Não deu para entrar na conta demo.');
      setEntrando(null);
    }
  }

  async function restaurarCaso() {
    if (entrando || resetando) return;
    setResetando(true);
    setErroAcao(null);
    try {
      await pedir('/api/auth/demo/resetar', { method: 'POST' });
      avisos.show({
        type: 'ok',
        title: 'Caso demo restaurado',
        text: 'Mapa, ficha, salas e pistas voltaram ao estado inicial.',
      });
    } catch (erro) {
      setErroAcao(erro instanceof ErroDaApi ? erro.message : 'Não deu para restaurar o caso demo.');
    } finally {
      setResetando(false);
    }
  }

  return (
    <TelaDeAcesso
      ambiente={
        <>
          <span className="eyebrow">Ambiente de demonstração</span>
          <p className="h1">Duas contas prontas para testar a mesa.</p>
          <p className="type">
            Entre como Mestre ou como Jogador no caso &ldquo;Sinal na Frequência 88.7&rdquo;, com
            mapa, ponto de interesse, pista e ficha já montados.
          </p>
        </>
      }
    >
      <div className="so-cel">
        <Marca />
      </div>
      <div className="col acesso-titulo" style={{ gap: 6 }}>
        <h1 className="h1">Modo demo</h1>
        <p className="muted">Escolha com qual conta quer entrar agora.</p>
      </div>

      {sessao.estado === 'logado' && (
        <Note>
          Você está conectado como <b>{sessao.usuario.nome}</b>. Clique abaixo para trocar para uma
          conta de demonstração.
        </Note>
      )}

      {estado.tipo === 'carregando' && (
        <div className="col" style={{ gap: 12 }} aria-busy="true">
          <Card pad className="col">
            <Skeleton variant="h" width="50%" />
            <Skeleton />
          </Card>
          <Card pad className="col">
            <Skeleton variant="h" width="50%" />
            <Skeleton />
          </Card>
        </div>
      )}

      {estado.tipo === 'desligada' && (
        <Banner tone="warn">
          O modo demo está desativado neste servidor. Entre com uma conta normal em{' '}
          <Link to="/entrar">/entrar</Link>.
        </Banner>
      )}

      {estado.tipo === 'erro' && (
        <Banner
          tone="err"
          action={
            <Button
              size="sm"
              onClick={() => {
                setEstado({ tipo: 'carregando' });
                setTentativa((n) => n + 1);
              }}
            >
              Tentar de novo
            </Button>
          }
        >
          {estado.mensagem}
        </Banner>
      )}

      {estado.tipo === 'pronto' && (
        <div className="col" style={{ gap: 12 }}>
          {estado.dados.contas.map((conta) => {
            const ehMestre = conta.papel === 'mestre';
            return (
              <Card key={conta.chave} pad className="col" style={{ gap: 10 }}>
                <div className="row between wrapx" style={{ gap: 8 }}>
                  <b>{conta.nome}</b>
                  <Tag tone={ehMestre ? 'gold' : 'blue'}>{ehMestre ? 'Mestre' : 'Jogador'}</Tag>
                </div>
                <p className="small muted">{conta.descricao}</p>
                <div className="col small muted" style={{ gap: 2 }}>
                  <span>
                    E-mail: <code>{conta.email}</code>
                  </span>
                  <span>
                    Senha: <code>{conta.senha}</code>
                  </span>
                </div>
                <Button
                  type="button"
                  variant={ehMestre ? 'primary' : 'secondary'}
                  wide
                  loading={entrando === conta.chave}
                  disabled={entrando !== null || resetando}
                  onClick={() => {
                    void entrarComo(conta.chave);
                  }}
                >
                  {ehMestre ? 'Entrar como Mestre' : 'Entrar como Jogador'}
                </Button>
              </Card>
            );
          })}

          <Note>
            Dica: abra esta página numa aba normal como <b>Mestre</b> e numa janela anônima como{' '}
            <b>Jogador</b> para testar a mesa ao vivo em tempo real.
          </Note>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={<Icon name="refresh" size="sm" />}
            loading={resetando}
            disabled={entrando !== null}
            onClick={() => {
              void restaurarCaso();
            }}
          >
            Restaurar caso demo
          </Button>
        </div>
      )}

      {erroAcao && <Banner tone="err">{erroAcao}</Banner>}

      <hr className="hr" />
      <div className="rodape">
        <p className="small muted">
          Prefere usar seu e-mail ou Discord? <Link to="/entrar">Entrar com outra conta</Link>.
        </p>
      </div>
    </TelaDeAcesso>
  );
}
