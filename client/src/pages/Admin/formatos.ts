// Textos da página de administração: tamanhos, tempos, os filtros das pessoas e a atividade dos
// casos.
import type { CasoNoAdmin, PessoaNoAdmin } from '@membrana/shared';
import { partesNoFuso } from '../../app/preferencias.ts';
import { paraBusca } from '../../casos/formatos.ts';

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
const UNIDADES = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** "512 B", "1,5 KB", "12,3 MB". */
export function tamanhoEmTexto(bytes: number): string {
  let valor = bytes;
  let unidade = 0;
  while (valor >= 1024 && unidade < UNIDADES.length - 1) {
    valor /= 1024;
    unidade += 1;
  }
  const numero = unidade === 0 ? String(valor) : valor.toFixed(1).replace(/\.0$/, '');
  return `${numero.replace('.', ',')} ${UNIDADES[unidade] ?? 'B'}`;
}

/** "28/12/2026", no fuso das preferências da pessoa. */
export function dataEmTexto(iso: string): string {
  const d = new Date(iso);
  const p = partesNoFuso(d);
  return `${String(p.dia).padStart(2, '0')}/${String(p.mes).padStart(2, '0')}/${String(d.getFullYear())}`;
}

/** "28/12/2026, 4h05". */
export function dataEHoraEmTexto(iso: string): string {
  const p = partesNoFuso(new Date(iso));
  return `${dataEmTexto(iso)}, ${String(p.horas)}h${String(p.minutos).padStart(2, '0')}`;
}

/** "há menos de 1 hora", "há 5 h", "há 3 dias". */
export function haQuanto(iso: string, agora = Date.now()): string {
  const passou = agora - new Date(iso).getTime();
  if (passou < HORA) return 'há menos de 1 hora';
  if (passou < DIA) return `há ${String(Math.floor(passou / HORA))} h`;
  const dias = Math.floor(passou / DIA);
  return dias === 1 ? 'há 1 dia' : `há ${String(dias)} dias`;
}

/** "E-mail e senha · Discord". */
export function entradasEmTexto(entradas: readonly ('email' | 'discord')[]): string {
  const partes = [
    ...(entradas.includes('email') ? ['E-mail e senha'] : []),
    ...(entradas.includes('discord') ? ['Discord'] : []),
  ];
  return partes.length > 0 ? partes.join(' · ') : 'Sem forma de entrar';
}

/** O backup roda todo dia às 4h: sem anotação, ou com mais de 2 dias, algo parou. */
export function backupAtrasado(iso: string | null, agora = Date.now()): boolean {
  return iso === null || agora - new Date(iso).getTime() > 2 * DIA;
}

/** As pessoas cujo nome ou e-mail têm o termo (sem acento e sem caixa); termo vazio, todas. */
export function filtrarPessoas<T extends Pick<PessoaNoAdmin, 'nome' | 'email'>>(
  pessoas: readonly T[],
  busca: string,
): T[] {
  const termo = paraBusca(busca);
  if (!termo) return [...pessoas];
  return pessoas.filter((p) => paraBusca(`${p.nome} ${p.email ?? ''}`).includes(termo));
}

/** Os filtros rápidos da aba Pessoas, na ordem dos botões. */
export const FILTROS_DE_PESSOAS = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'reais', rotulo: 'Reais' },
  { id: 'demo', rotulo: 'Demo' },
  { id: 'admins', rotulo: 'Admins' },
  { id: 'bloqueados', rotulo: 'Bloqueados' },
] as const;
export type FiltroDePessoas = (typeof FILTROS_DE_PESSOAS)[number]['id'];

type Marcas = Pick<PessoaNoAdmin, 'demo' | 'admin' | 'bloqueadaEm'>;
const TESTES: Record<FiltroDePessoas, (p: Marcas) => boolean> = {
  todos: () => true,
  reais: (p) => !p.demo,
  demo: (p) => p.demo,
  admins: (p) => p.admin,
  bloqueados: (p) => p.bloqueadaEm !== null,
};

/** As pessoas que passam no filtro rápido ("Reais" é quem não é conta da demo). */
export function porFiltro<T extends Marcas>(pessoas: readonly T[], filtro: FiltroDePessoas): T[] {
  return pessoas.filter(TESTES[filtro]);
}

/** Quantas pessoas cada filtro rápido mostra. */
export function contarPorFiltro(pessoas: readonly Marcas[]): Record<FiltroDePessoas, number> {
  const contas = { todos: 0, reais: 0, demo: 0, admins: 0, bloqueados: 0 };
  for (const { id } of FILTROS_DE_PESSOAS) contas[id] = porFiltro(pessoas, id).length;
  return contas;
}

/** A partir daqui, os aparelhos conectados ganham destaque: conta emprestada ou sessões esquecidas. */
export const MUITOS_APARELHOS = 4;
export const muitosAparelhos = (sessoes: number) => sessoes >= MUITOS_APARELHOS;

/** "Em nenhum aparelho", "Em 1 aparelho", "Em 3 aparelhos". */
export function aparelhosEmTexto(sessoes: number): string {
  if (sessoes === 0) return 'Em nenhum aparelho';
  return sessoes === 1 ? 'Em 1 aparelho' : `Em ${String(sessoes)} aparelhos`;
}

/** Com uma sessão de jogo nestes dias, o caso está ativo. */
const DIAS_DE_ATIVIDADE = 14;

export type AtividadeDoCaso =
  | { estado: 'encerrado'; rotulo: 'Encerrado' }
  | { estado: 'demo'; rotulo: 'Demo' }
  | { estado: 'ativo'; rotulo: 'Ativo' }
  | { estado: 'parado'; rotulo: 'Parado' }
  | { estado: 'sem-sessoes'; rotulo: 'Sem sessões' };

/** Encerrado vem antes de tudo; depois, a demo; depois, a última sessão de jogo. */
export function atividadeDoCaso(
  caso: Pick<CasoNoAdmin, 'encerradoEm' | 'demo' | 'ultimaSessaoEm'>,
  agora = Date.now(),
): AtividadeDoCaso {
  if (caso.encerradoEm) return { estado: 'encerrado', rotulo: 'Encerrado' };
  if (caso.demo) return { estado: 'demo', rotulo: 'Demo' };
  if (!caso.ultimaSessaoEm) return { estado: 'sem-sessoes', rotulo: 'Sem sessões' };
  return agora - new Date(caso.ultimaSessaoEm).getTime() <= DIAS_DE_ATIVIDADE * DIA
    ? { estado: 'ativo', rotulo: 'Ativo' }
    : { estado: 'parado', rotulo: 'Parado' };
}
