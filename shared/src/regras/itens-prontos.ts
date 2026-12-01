// O catálogo de itens que todo mestre recebe na lista "Meus itens" (uma vez só, na primeira vez que
// ela é aberta; depois são itens dele, para editar ou excluir). Veio do antigo catálogo do Arquivo.
import type { DadoDoItem } from '../schemas/itens.ts';

export interface ItemPronto {
  nome: string;
  categoria: string;
  espacos: number;
  descricao: string;
  dados: DadoDoItem[];
}

export const ITENS_PRONTOS: readonly ItemPronto[] = [
  {
    nome: 'Lanterna tática',
    categoria: 'Luz',
    espacos: 1,
    descricao:
      'Feixe forte e estreito. Com ela, testes de Percepção em salas escuras não sofrem penalidade. A bateria dura uma cena; trocar a pilha gasta a ação da rodada.',
    dados: [],
  },
  {
    nome: 'Lanterna de cabeça',
    categoria: 'Luz',
    espacos: 1,
    descricao:
      'Luz fraca, mas presa à testa: as duas mãos ficam livres para escalar, arrombar ou segurar outra coisa.',
    dados: [],
  },
  {
    nome: 'Lanterna UV',
    categoria: 'Luz',
    espacos: 1,
    descricao:
      'Luz ultravioleta. Revela sangue limpo, fluidos e marcas feitas com tinta invisível; o mestre diz o que aparece.',
    dados: [],
  },
  {
    nome: 'Sinalizador',
    categoria: 'Luz',
    espacos: 1,
    descricao:
      'Acende uma luz vermelha forte por uma cena inteira. Dá para jogar longe para iluminar um corredor ou chamar atenção.',
    dados: [],
  },
  {
    nome: 'Isqueiro',
    categoria: 'Luz',
    espacos: 1,
    descricao:
      'Chama pequena e confiável. Acende velas, papel e pavios; não ilumina mais que um passo à frente.',
    dados: [],
  },
  {
    nome: 'Pé de cabra',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Ao arrombar, o dado de Atletismo sobe um passo. Também serve como arma improvisada.',
    dados: [],
  },
  {
    nome: 'Kit de gazuas',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Sem ele, destrancar uma fechadura comum não é possível. Com ele, vale a regra de destrancar pelo dado de Crime.',
    dados: [],
  },
  {
    nome: 'Multiferramenta',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Alicate, chaves e lâmina num só objeto. Permite testes de Máquinas onde, sem ferramenta, só daria para olhar.',
    dados: [],
  },
  {
    nome: 'Corda de 15 metros',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao: 'Alcançar com corda conta como o jeito seguro, mesmo gastando uma ação só.',
    dados: [],
  },
  {
    nome: 'Rádio comunicador',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao: 'Vem em par. Funciona até 1 km sem obstáculos; no subsolo, só chiado.',
    dados: [],
  },
  {
    nome: 'Câmera instantânea',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Uma foto de um ponto investigado vira uma pista em papel, que pode ser apresentada ao grupo sem estar lá.',
    dados: [],
  },
  {
    nome: 'Notebook',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Permite testes de Tecnologia fora de uma base: copiar arquivos, ler câmeras, quebrar senhas simples.',
    dados: [],
  },
  {
    nome: 'Kit de primeiros socorros',
    categoria: 'Proteção',
    espacos: 1,
    descricao:
      'Três usos. Cada uso permite um teste de Medicina para estabilizar alguém ou recuperar PV igual à RB.',
    dados: [],
  },
  {
    nome: 'Colete balístico',
    categoria: 'Proteção',
    espacos: 1,
    descricao:
      'Reduz em 2 o dano de cada tiro recebido. Pesado: Furtividade e Acrobacia descem um passo enquanto você o usa.',
    dados: [],
  },
  {
    nome: 'Máscara de gás',
    categoria: 'Proteção',
    espacos: 1,
    descricao:
      'Protege de fumaça e gases. Testes de Vigor contra o que se respira passam a ter DT 5.',
    dados: [],
  },
  {
    nome: 'Calmante',
    categoria: 'Proteção',
    espacos: 1,
    descricao: 'Ao tomar, recupere PD igual a um d4. Até o fim da cena, Percepção desce um passo.',
    dados: [],
  },
  {
    nome: 'Sal grosso',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Uma linha de sal numa porta ou janela. Algumas entidades não cruzam; o mestre sabe quais.',
    dados: [],
  },
  {
    nome: 'Giz ritualístico',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Para copiar ou desenhar símbolos. Um símbolo copiado vira uma pista que outra pessoa pode estudar com Ocultismo.',
    dados: [],
  },
  {
    nome: 'Diário de anotações ocultas',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Anotações de um investigador que veio antes. Ao consultar, o dado de Ocultismo sobe um passo; o mestre decide o que o dono anterior deixou por escrever.',
    dados: [],
  },
  {
    nome: 'Amuleto de ferro',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Uma vez, quando você for perder PD por algo paranormal, não perde. Depois disso o amuleto racha e vira só ferro.',
    dados: [],
  },
];
