// O que o cadastro e a entrada por e-mail aceitam. O servidor valida com estes schemas.
import { z } from 'zod';
import { MAX_SENHA, MIN_SENHA } from './senha.ts';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Digite um e-mail válido, como nome@exemplo.com.' }));

export const esquemaCadastro = z.object({
  nome: z
    .string()
    .trim()
    .min(1, { error: 'Diga como você quer aparecer na mesa.' })
    .max(60, { error: 'Use até 60 caracteres.' }),
  email,
  senha: z
    .string()
    .min(MIN_SENHA, { error: `Use pelo menos ${String(MIN_SENHA)} caracteres.` })
    .max(MAX_SENHA, { error: `Use até ${String(MAX_SENHA)} caracteres.` }),
  aceite: z.literal(true, { error: 'É preciso aceitar como a MEMBRANA guarda seus dados.' }),
  manter: z.boolean().default(true),
});

export const esquemaEntrar = z.object({
  email,
  // Na entrada não se valida tamanho: senha errada é só "não confere".
  senha: z.string().min(1, { error: 'Digite sua senha.' }).max(MAX_SENHA),
  manter: z.boolean().default(false),
});

export type DadosDeCadastro = z.input<typeof esquemaCadastro>;
export type DadosDeEntrada = z.input<typeof esquemaEntrar>;

/**
 * Para onde voltar depois de entrar: só caminhos deste site. "/casos/1" sim; "//outro.com",
 * "/\outro.com" e "https://…" não (redirecionamento aberto). Caractere de controle também não: o
 * navegador descarta TAB e quebra de linha da URL, e "/\t/outro.com" viraria "//outro.com".
 * Vale no servidor (retorno do Discord) e no client (depois do login por e-mail).
 */
export function caminhoSeguro(voltar: unknown): string {
  return typeof voltar === 'string' &&
    /^\/(?![/\\])/.test(voltar) &&
    // eslint-disable-next-line no-control-regex -- é justamente o que se quer recusar
    !/[\u0000-\u001f\u007f]/.test(voltar)
    ? voltar
    : '/';
}

/* ---------- Recuperar a senha (4.21) ---------- */

/** POST /api/auth/esqueci: só o e-mail. Responde 404 (EMAIL_SEM_CONTA) se o e-mail não tem conta. */
export const esquemaEsqueci = z.object({ email });

/** POST /api/auth/redefinir: o código do link e a senha nova. */
export const esquemaRedefinir = z.object({
  token: z.string().min(1).max(200),
  senha: z
    .string()
    .min(MIN_SENHA, { error: `Use pelo menos ${String(MIN_SENHA)} caracteres.` })
    .max(MAX_SENHA, { error: `Use até ${String(MAX_SENHA)} caracteres.` }),
});
