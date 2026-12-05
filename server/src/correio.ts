// Envio de e-mail por SMTP (nodemailer), para confirmar o cadastro. Sem SMTP_URL, não há correio e
// nada sai: o cadastro segue sem pedir confirmação. Os testes trocam por um correio falso.
import nodemailer from 'nodemailer';
import sharp from 'sharp';

const CID_SELO = 'membrana-selo';
const FONTE_TITULO = "'IM Fell English', Georgia, 'Times New Roman', serif";
const FONTE_UI =
  "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Selo da MEMBRANA (mesmo traço de client/src/ui/Marca.tsx com as cores de tokens.css). */
const SELO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32" fill="none">
  <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" stroke="#ebe3d8" stroke-width="1.75"/>
  <polyline points="4,9 14,15 14,29" stroke="#4a3b3d" stroke-width="1.25"/>
  <polyline points="28,9 18,15 18,29" stroke="#4a3b3d" stroke-width="1.25"/>
  <path d="M16 1V31" stroke="#d4472f" stroke-width="2.25"/>
  <polygon points="16,7 19.5,16 16,25 12.5,16" fill="#050404" stroke="#9f2a1d" stroke-width="1.75"/>
  <circle cx="16" cy="16" r="1.75" fill="#e3b552"/>
</svg>`;

let seloPng: Promise<Buffer> | undefined;
function obterSeloPng(): Promise<Buffer> {
  seloPng ??= sharp(Buffer.from(SELO_SVG)).resize(64, 64).png().toBuffer();
  return seloPng;
}

export interface Mensagem {
  para: string;
  assunto: string;
  texto: string;
  html: string;
}

export interface Correio {
  enviar: (mensagem: Mensagem) => Promise<void>;
}

export function correioSmtp(url: string, remetente: string): Correio {
  const transporte = nodemailer.createTransport(url);
  return {
    async enviar({ para, assunto, texto, html }) {
      const attachments = html.includes(`cid:${CID_SELO}`)
        ? [
            {
              filename: 'membrana-selo.png',
              content: await obterSeloPng(),
              cid: CID_SELO,
              contentType: 'image/png',
              contentDisposition: 'inline' as const,
            },
          ]
        : undefined;
      await transporte.sendMail({
        from: remetente,
        to: para,
        subject: assunto,
        text: texto,
        html,
        ...(attachments && { attachments }),
      });
    },
  };
}

const escapar = (texto: string) =>
  texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

interface ModeloHtml {
  preheader: string;
  etiqueta: string;
  titulo: string;
  saudacao: string;
  corpo: string;
  textoBotao: string;
  link: string;
  validade: string;
  aviso: string;
}

/** Layout HTML responsivo com a identidade escura e vermelha da MEMBRANA (CSS inline para clientes de e-mail). */
function montarHtml({
  preheader,
  etiqueta,
  titulo,
  saudacao,
  corpo,
  textoBotao,
  link,
  validade,
  aviso,
}: ModeloHtml): string {
  const linkEscapado = escapar(link);
  return [
    '<!doctype html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width,initial-scale=1" />',
    `<title>${escapar(titulo)}</title>`,
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=IM+Fell+English&display=swap" />',
    "<style>@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=IM+Fell+English&display=swap');</style>",
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=IM+Fell+English&display=swap" />',
    "<style>@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=IM+Fell+English&display=swap');</style>",
    '</head>',
    `<body style="margin:0;padding:0;background-color:#080607;color:#ebe3d8;font-family:${FONTE_UI};">`,
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapar(preheader)}</div>`,
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#080607;padding:32px 16px;">',
    '<tr>',
    '<td align="center">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background-color:#0f0b0c;border:1px solid #33282a;border-radius:8px;overflow:hidden;">',
    '<tr>',
    '<td style="padding:20px 28px;border-bottom:2px solid #9f2a1d;background-color:#050404;">',
    '<table role="presentation" cellpadding="0" cellspacing="0">',
    '<tr>',
    `<td style="vertical-align:middle;"><img src="cid:${CID_SELO}" width="32" height="32" alt="MEMBRANA" style="display:block;border:0;" /></td>`,
    '<td style="padding-left:12px;vertical-align:middle;">',
    `<div style="font-family:${FONTE_TITULO};font-size:22px;line-height:1;font-weight:400;letter-spacing:0.2em;color:#ebe3d8;">MEMBRANA</div>`,
    `<div style="margin-top:4px;font-family:${FONTE_UI};font-size:11px;line-height:1;font-weight:600;color:#a69c91;">Mesa virtual de RPG</div>`,
    '</td>',
    '</tr>',
    '</table>',
    '</td>',
    '</tr>',
    '<tr>',
    '<td style="padding:28px;">',
    `<p style="margin:0 0 8px;font-family:${FONTE_UI};font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#e8785f;">${escapar(etiqueta)}</p>`,
    `<h1 style="margin:0 0 16px;font-family:${FONTE_TITULO};font-size:26px;line-height:1.25;font-weight:400;color:#ebe3d8;">${escapar(titulo)}</h1>`,
    `<p style="margin:0 0 12px;font-family:${FONTE_UI};font-size:15px;line-height:1.6;color:#ebe3d8;">${escapar(saudacao)}</p>`,
    `<p style="margin:0 0 24px;font-family:${FONTE_UI};font-size:15px;line-height:1.6;color:#a69c91;">${escapar(corpo)}</p>`,
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;">',
    '<tr>',
    '<td style="border-radius:6px;background-color:#9f2a1d;">',
    `<a href="${linkEscapado}" style="display:inline-block;padding:12px 24px;font-family:${FONTE_UI};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:6px;">${escapar(textoBotao)}</a>`,
    '</td>',
    '</tr>',
    '</table>',
    `<p style="margin:0 0 20px;font-family:${FONTE_UI};font-size:13px;line-height:1.5;color:#a69c91;">${escapar(validade)}</p>`,
    '<div style="padding:12px 14px;background-color:#161112;border:1px solid #231a1b;border-radius:6px;">',
    '<p style="margin:0 0 4px;font-size:12px;color:#7f766e;">Se o botão não abrir, copie e cole este link no navegador:</p>',
    `<p style="margin:0;font-size:12px;line-height:1.4;word-break:break-all;color:#a69c91;"><a href="${linkEscapado}" style="color:#e8785f;text-decoration:underline;">${linkEscapado}</a></p>`,
    '</div>',
    '</td>',
    '</tr>',
    '<tr>',
    '<td style="padding:16px 28px;border-top:1px solid #231a1b;background-color:#050404;">',
    `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#7f766e;">${escapar(aviso)}</p>`,
    '<p style="margin:0;font-size:11px;color:#7f766e;">MEMBRANA · Mesa online para investigação paranormal</p>',
    '</td>',
    '</tr>',
    '</table>',
    '</td>',
    '</tr>',
    '</table>',
    '</body>',
    '</html>',
  ].join('\n');
}

/** O e-mail com o link de confirmação, em texto e em HTML com o visual da MEMBRANA. */
export function mensagemDeConfirmacao(para: string, nome: string, link: string): Mensagem {
  const saudacao = `Olá, ${nome}.`;
  return {
    para,
    assunto: 'Confirme seu e-mail na MEMBRANA',
    texto: [
      saudacao,
      '',
      'Para confirmar que este e-mail é seu, abra o link abaixo (vale por 2 dias):',
      link,
      '',
      'Se não foi você que criou a conta, pode ignorar esta mensagem.',
    ].join('\n'),
    html: montarHtml({
      preheader: 'Confirme seu endereço de e-mail na MEMBRANA (link válido por 2 dias).',
      etiqueta: 'Confirmação de conta',
      titulo: 'Confirme seu e-mail',
      saudacao,
      corpo:
        'Para confirmar que este endereço de e-mail pertence à sua conta na MEMBRANA, clique no botão abaixo.',
      textoBotao: 'Confirmar meu e-mail',
      link,
      validade: 'Este link vale por 2 dias.',
      aviso: 'Se não foi você que criou a conta, pode ignorar esta mensagem com segurança.',
    }),
  };
}

/** O e-mail de "esqueci a senha": um link que vale 30 minutos, uma vez só. */
export function mensagemDeRedefinicao(para: string, nome: string, link: string): Mensagem {
  const saudacao = nome ? `Olá, ${nome}.` : 'Olá.';
  return {
    para,
    assunto: 'Redefinir sua senha na MEMBRANA',
    texto: [
      saudacao,
      '',
      'Alguém pediu para redefinir a senha desta conta. Para criar uma senha nova, abra o link',
      'abaixo. Ele vale por 30 minutos e funciona uma vez só:',
      link,
      '',
      'Se não foi você, ignore esta mensagem: sua senha continua a mesma.',
    ].join('\n'),
    html: montarHtml({
      preheader: 'Link para criar uma nova senha na MEMBRANA (vale por 30 minutos).',
      etiqueta: 'Redefinição de senha',
      titulo: 'Crie uma nova senha',
      saudacao,
      corpo:
        'Recebemos um pedido para redefinir a senha desta conta. Para escolher uma nova senha, clique no botão abaixo.',
      textoBotao: 'Criar uma senha nova',
      link,
      validade: 'Este link vale por 30 minutos e funciona uma vez só.',
      aviso: 'Se não foi você quem pediu, ignore esta mensagem: sua senha continua a mesma.',
    }),
  };
}
