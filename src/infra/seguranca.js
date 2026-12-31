import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

/** Hash de senha com scrypt e sal aleatório. Formato: scrypt$sal$hash */
export async function gerarHashSenha(senha) {
  const sal = randomBytes(16).toString('hex');
  const hash = await scryptAsync(senha, sal, 64);
  return `scrypt$${sal}$${hash.toString('hex')}`;
}

export async function verificarSenha(senha, armazenado) {
  if (typeof senha !== 'string' || typeof armazenado !== 'string') return false;
  const [algoritmo, sal, hashEsperado] = armazenado.split('$');
  if (algoritmo !== 'scrypt' || !sal || !hashEsperado) return false;
  const hash = await scryptAsync(senha, sal, 64);
  const esperado = Buffer.from(hashEsperado, 'hex');
  return esperado.length === hash.length && timingSafeEqual(hash, esperado);
}

function assinar(texto, segredo) {
  return createHmac('sha256', segredo).update(texto).digest('base64url');
}

function comparar(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Token de sessão assinado (HMAC-SHA256) com expiração. */
export function assinarSessao(dados, segredo, duracaoSeg, agora = Date.now()) {
  const corpo = Buffer.from(JSON.stringify({ ...dados, exp: agora + duracaoSeg * 1000 })).toString('base64url');
  return `${corpo}.${assinar(corpo, segredo)}`;
}

export function lerSessao(token, segredo, agora = Date.now()) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [corpo, assinatura] = token.split('.');
  if (!comparar(assinatura, assinar(corpo, segredo))) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    return dados.exp > agora ? dados : null;
  } catch {
    return null;
  }
}

/**
 * Token do QR Code da unidade. Muda a cada janela de tempo, para que uma foto
 * do QR compartilhada no WhatsApp expire. Aceita a janela atual e a anterior.
 */
export function tokenQrDaJanela(unidadeId, segredo, janelaSeg, agora = Date.now()) {
  const janela = Math.floor(agora / 1000 / janelaSeg);
  return assinar(`qr:${unidadeId}:${janela}`, segredo).slice(0, 22);
}

export function validarTokenQr(unidadeId, token, segredo, janelaSeg, agora = Date.now()) {
  if (typeof token !== 'string') return false;
  const atual = tokenQrDaJanela(unidadeId, segredo, janelaSeg, agora);
  const anterior = tokenQrDaJanela(unidadeId, segredo, janelaSeg, agora - janelaSeg * 1000);
  return comparar(token, atual) || comparar(token, anterior);
}

/** CPF não é guardado em texto puro: busca usa o HMAC; a tela mostra só os 2 últimos dígitos. */
export function hashCpf(cpf, segredo) {
  return assinar(`cpf:${cpf}`, segredo);
}

/** HMAC genérico (uso interno: códigos de ativação etc.). Nunca guardar o valor em texto puro. */
export function hmac(texto, segredo) {
  return assinar(texto, segredo);
}
