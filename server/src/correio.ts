// Envio de e-mail por SMTP (nodemailer), para confirmar o cadastro. Sem SMTP_URL, não há correio e
// nada sai: o cadastro segue sem pedir confirmação. Os testes trocam por um correio falso.
import nodemailer from 'nodemailer';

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
      await transporte.sendMail({ from: remetente, to: para, subject: assunto, text: texto, html });
    },
  };
}

const escapar = (texto: string) =>
  texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** O e-mail com o link de confirmação, em texto e em HTML simples. */
export function mensagemDeConfirmacao(para: string, nome: string, link: string): Mensagem {
  return {
    para,
    assunto: 'Confirme seu e-mail na MEMBRANA',
    texto: [
      `Olá, ${nome}.`,
      '',
      'Para confirmar que este e-mail é seu, abra o link abaixo (vale por 2 dias):',
      link,
      '',
      'Se não foi você que criou a conta, pode ignorar esta mensagem.',
    ].join('\n'),
    html: [
      `<p>Olá, ${escapar(nome)}.</p>`,
      '<p>Para confirmar que este e-mail é seu, abra o link abaixo (vale por 2 dias):</p>',
      `<p><a href="${escapar(link)}">Confirmar meu e-mail</a></p>`,
      '<p>Se não foi você que criou a conta, pode ignorar esta mensagem.</p>',
    ].join('\n'),
  };
}
