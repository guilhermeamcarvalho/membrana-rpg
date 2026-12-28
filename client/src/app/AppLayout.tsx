// Estrutura de todas as páginas fora da mesa: cabeçalho global, conteúdo e, no celular, a barra
// de baixo. O caso vem da URL (/campanhas/:id/...); o personagem, do próprio caso.
import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch } from 'react-router';
import type { CampanhaDetalhe } from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { useMe } from '../auth/sessao.tsx';
import { PAPEL, iniciais } from '../casos/formatos.ts';
import { Card, Icon, Marca, Skeleton, Tag, useCarga, type NomeDoIcone } from '../ui/index.ts';
import { ContextoDoCelular, NADA_PROPRIO, type CelularProprio } from './celular.tsx';
import { Notificacoes, useNotificacoes } from './Notificacoes.tsx';
import './app.css';

interface ItemDoMenu {
  para: string;
  rotulo: string;
  icone: NomeDoIcone;
  /** Para que serve a tela, em poucas palavras: aparece como dica no menu. */
  dica: string;
}

const MENU: ItemDoMenu[] = [
  { para: '/', rotulo: 'Central', icone: 'home', dica: 'Seu resumo: casos, convites e agenda' },
  { para: '/casos', rotulo: 'Casos', icone: 'folder', dica: 'Suas campanhas e as mesas de jogo' },
  {
    para: '/personagens',
    rotulo: 'Personagens',
    icone: 'users',
    dica: 'Criar e abrir fichas de personagem',
  },
  { para: '/arquivo', rotulo: 'Arquivo', icone: 'book', dica: 'Regras, perícias, itens e ameaças' },
  {
    para: '/tutorial',
    rotulo: 'Tutorial',
    icone: 'capelo',
    dica: 'Aprender a jogar e a mestrar, com guias e casos de treino',
  },
];

/** Só para quem administra o servidor; no celular, o link fica no Perfil. */
const ITEM_DA_ADMINISTRACAO: ItemDoMenu = {
  para: '/admin',
  rotulo: 'Administração',
  icone: 'shield',
  dica: 'Pessoas, casos e o estado do servidor',
};

// No celular, cinco abas: o Tutorial fica de fora (os treinos são para a tela do computador, e os
// guias estão no Arquivo).
const BARRA_DO_CELULAR: ItemDoMenu[] = [
  ...MENU.filter((i) => i.para !== '/tutorial'),
  { para: '/perfil', rotulo: 'Perfil', icone: 'user', dica: 'Sua conta e preferências' },
];

/** Nome da página no cabeçalho do celular. */
function tituloDaRota(caminho: string): string {
  if (caminho === '/casos/novo') return 'Novo caso';
  if (caminho.startsWith('/casos')) return 'Casos';
  const item = [...MENU, ...BARRA_DO_CELULAR, ITEM_DA_ADMINISTRACAO].find(
    (i) => i.para !== '/' && caminho.startsWith(i.para),
  );
  return item?.rotulo ?? 'Central';
}

/** O caso aberto na URL, para o cabeçalho dizer onde a pessoa está. */
function useCasoDaUrl() {
  const dentro = useMatch('/campanhas/:id/*');
  const id = dentro?.params.id ?? null;
  return useCarga(id && `/api/campanhas/${id}`, (signal) =>
    pedir<{ campanha: CampanhaDetalhe }>(`/api/campanhas/${id ?? ''}`, { signal }).then(
      (r) => r.campanha,
    ),
  );
}

/** Faixa acima da página quando ela é de um caso: onde a pessoa está e como voltar ao caso. */
function ContextoDoCaso({ caso }: { caso: CampanhaDetalhe }) {
  const papel = PAPEL[caso.papel];
  return (
    <div className="ctx">
      <nav className="ctx-trilha" aria-label="Caminho do caso">
        <Link className="ctx-voltar" to="/casos">
          <Icon name="back" size="sm" />
          <span>Casos</span>
        </Link>
        <span className="ctx-sep" aria-hidden="true">
          /
        </span>
        <Link className="ctx-caso" to={`/casos/${caso.id}`}>
          <b>{caso.nome}</b>
        </Link>
      </nav>
      {caso.papel === 'mestre' ? (
        <span className="ctx-selo">Mestre</span>
      ) : (
        <Tag tone={papel.tom}>{papel.voce}</Tag>
      )}
    </div>
  );
}

/** Enquanto o código da página chega: o esqueleto, nunca uma tela em branco. */
export function CarregandoPagina() {
  return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 64 }} aria-busy="true">
      <span className="sr-only">Carregando a página…</span>
      <Card pad className="col">
        <Skeleton variant="h" width="40%" />
        <Skeleton />
        <Skeleton width="70%" />
      </Card>
    </div>
  );
}

export function AppLayout() {
  const { sessao } = useMe();
  const local = useLocation();
  const caso = useCasoDaUrl();
  const casoAberto = caso.carga.estado === 'pronto' ? caso.carga.dados : null;
  const nome = sessao.estado === 'logado' ? sessao.usuario.nome : '';
  const menu =
    sessao.estado === 'logado' && sessao.usuario.admin ? [...MENU, ITEM_DA_ADMINISTRACAO] : MENU;
  const sino = useNotificacoes(sessao.estado === 'logado' ? sessao.usuario.id : '');
  // Criação e Ficha trazem o próprio cabeçalho e a própria barra no celular (celular.tsx).
  const [proprio, setProprio] = useState<CelularProprio>(NADA_PROPRIO);

  return (
    <div className="app">
      <a className="pular" href="#conteudo">
        Pular para o conteúdo
      </a>

      {/* Computador: barra lateral fixa, sempre com o nome de cada tela. */}
      <header className="top">
        <Marca />
        <nav className="nav" aria-label="Principal">
          {menu.map((item) => (
            <NavLink
              key={item.para}
              to={item.para}
              end={item.para === '/'}
              title={item.dica}
              className={({ isActive }) => (isActive ? 'on' : '')}
            >
              <Icon name={item.icone} />
              <span className="nav-rotulo">{item.rotulo}</span>
            </NavLink>
          ))}
        </nav>
        <Link
          className="btn top-codigo"
          to="/convite"
          title="Recebeu um código ou link do mestre? Entre no caso por aqui"
        >
          <Icon name="key" size="sm" />
          <span className="nav-rotulo">Entrar com código</span>
        </Link>
        <div className="end">
          <Link className="top-perfil" to="/perfil" aria-label={`Perfil de ${nome}`} title={nome}>
            <span className="av sm" aria-hidden="true">
              {iniciais(nome)}
            </span>
            <span className="nav-rotulo top-nome" aria-hidden="true">
              {nome}
            </span>
          </Link>
          <Notificacoes dados={sino} />
        </div>
      </header>

      {!proprio.topo && (
        <header className="m-top">
          <Marca compacta />
          <div className="t">
            <b>{casoAberto?.nome ?? tituloDaRota(local.pathname)}</b>
          </div>
          <Notificacoes dados={sino} />
        </header>
      )}

      <main id="conteudo" className="app-conteudo" tabIndex={-1}>
        {casoAberto && <ContextoDoCaso caso={casoAberto} />}
        <Suspense fallback={<CarregandoPagina />}>
          <ContextoDoCelular value={setProprio}>
            <Outlet />
          </ContextoDoCelular>
        </Suspense>
      </main>

      {!proprio.barra && <BarraDoCelular />}
    </div>
  );
}

function BarraDoCelular() {
  return (
    <nav className="m-tabbar" aria-label="Principal">
      {BARRA_DO_CELULAR.map((item) => (
        <NavLink
          key={item.para}
          to={item.para}
          end={item.para === '/'}
          className={({ isActive }) => (isActive ? 'on' : '')}
        >
          <Icon name={item.icone} />
          {item.rotulo}
        </NavLink>
      ))}
    </nav>
  );
}
