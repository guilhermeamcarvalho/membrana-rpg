// A página de administração (/admin): o que o servidor manda sobre as pessoas, os casos e o próprio
// servidor. Só quem foi marcado pelo script `tornar-admin` lê; para os outros, a página não existe.

/** Uma conta, como o administrador a vê. As datas vêm em ISO. */
export interface PessoaNoAdmin {
  id: string;
  nome: string;
  email: string | null;
  /** Como a pessoa entra: por e-mail e senha, pelo Discord ou pelos dois. */
  entradas: ('email' | 'discord')[];
  criadaEm: string;
  /** Nulo: não usou o app desde que o último acesso passou a ser anotado. */
  ultimoAcessoEm: string | null;
  bloqueadaEm: string | null;
  admin: boolean;
  /** Uma das contas prontas da /demo: ninguém mexe nelas pela página. */
  demo: boolean;
  /** Em quantos casos a pessoa mestra e em quantos joga. */
  casos: { mestre: number; jogador: number };
  /** Sessões abertas agora (aparelhos conectados). */
  sessoes: number;
}

/** Um caso, só para olhar: o administrador não entra no Escudo nem na mesa de ninguém. */
export interface CasoNoAdmin {
  id: string;
  numero: number | null;
  nome: string;
  /** O nome de quem mestra; nulo se o mestre saiu do caso. */
  mestre: string | null;
  jogadores: number;
  cenas: number;
  personagens: number;
  pistas: number;
  /** Quando começou a última sessão de jogo na mesa; nulo se nunca houve. */
  ultimaSessaoEm: string | null;
  criadoEm: string;
  encerradoEm: string | null;
  demo: boolean;
  /** O papel do próprio administrador no caso; nulo se ele não está nele (e não o abre daqui). */
  meuPapel: 'mestre' | 'jogador' | null;
}

/** O estado do servidor. */
export interface SistemaNoAdmin {
  versao: string;
  node: string;
  /** Quando o servidor subiu (ISO). */
  ligadoDesde: string;
  smtp: boolean;
  discord: boolean;
  demo: boolean;
  /** O banco, com o arquivo de escrita (WAL), em bytes. */
  bancoBytes: number;
  uploads: { arquivos: number; bytes: number };
  /** O último backup que deu certo, como o backup.sh anotou; nulo se não há anotação. */
  ultimoBackupEm: string | null;
}

/** A senha provisória que o administrador manda à pessoa por um canal privado. */
export interface SenhaProvisoriaNoAdmin {
  nome: string;
  email: string;
  senha: string;
}
