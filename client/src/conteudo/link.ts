// O endereço de um trecho do Arquivo, sem carregar o conteúdo dele (a Central e a mesa só apontam).

/** O endereço de uma seção do Arquivo, ou de uma entrada dela (o fim do id, como "pedir-testes"). */
export function linkDoArquivo(secao: string, entrada?: string): string {
  const parametros = new URLSearchParams({ secao, ...(entrada && { entrada }) });
  return `/arquivo?${parametros.toString()}`;
}
