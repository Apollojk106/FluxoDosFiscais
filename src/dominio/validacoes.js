import { ErroValidacao } from './erros.js';
import { FUNCAO_FISCAL, PERIODO, TIPO_CADASTRO_FISCAL } from './constantes.js';

const TAMANHO_MAX_IMAGEM_BYTES = 2 * 1024 * 1024;

export function somenteDigitos(valor) {
  return String(valor ?? '').replace(/\D/g, '');
}

/** Valida CPF pelos dígitos verificadores (sem aceitar sequências repetidas). */
export function validarCpf(valor) {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) {
    throw new ErroValidacao('CPF inválido.', 'CPF_INVALIDO');
  }
  const calcular = (tamanho) => {
    const soma = [...cpf.slice(0, tamanho)].reduce((acc, d, i) => acc + Number(d) * (tamanho + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  if (calcular(9) !== Number(cpf[9]) || calcular(10) !== Number(cpf[10])) {
    throw new ErroValidacao('CPF inválido.', 'CPF_INVALIDO');
  }
  return cpf;
}

export function validarEmail(valor) {
  const email = String(valor ?? '').trim().toLowerCase();
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ErroValidacao('E-mail inválido.', 'EMAIL_INVALIDO');
  }
  return email;
}

export function validarTelefone(valor) {
  const tel = somenteDigitos(valor);
  if (tel.length < 10 || tel.length > 13) {
    throw new ErroValidacao('Telefone inválido. Informe com DDD.', 'TELEFONE_INVALIDO');
  }
  return tel;
}

export function validarTexto(valor, { nome, min = 1, max = 120 }) {
  const texto = String(valor ?? '').trim();
  if (texto.length < min || texto.length > max) {
    throw new ErroValidacao(`${nome} deve ter entre ${min} e ${max} caracteres.`, 'TEXTO_INVALIDO');
  }
  return texto;
}

export function validarSenha(valor) {
  if (typeof valor !== 'string' || valor.length < 8 || valor.length > 200) {
    throw new ErroValidacao('A senha deve ter entre 8 e 200 caracteres.', 'SENHA_INVALIDA');
  }
  return valor;
}

export function validarFuncao(valor) {
  if (!Object.values(FUNCAO_FISCAL).includes(valor)) {
    throw new ErroValidacao('Função inválida. Use LEDOR, VOLANTE ou FISCAL_SALA.', 'FUNCAO_INVALIDA');
  }
  return valor;
}

export function validarPeriodos(valores) {
  if (!Array.isArray(valores) || valores.length === 0) {
    throw new ErroValidacao('Informe ao menos um período de trabalho.', 'PERIODO_INVALIDO');
  }
  const permitidos = Object.values(PERIODO);
  const unicos = [...new Set(valores)];
  if (unicos.some((p) => !permitidos.includes(p))) {
    throw new ErroValidacao('Período inválido. Use MANHA, TARDE ou INTEGRAL.', 'PERIODO_INVALIDO');
  }
  if (unicos.includes(PERIODO.INTEGRAL) && unicos.length > 1) {
    throw new ErroValidacao('INTEGRAL não pode ser combinado com outros períodos.', 'PERIODO_INVALIDO');
  }
  return unicos;
}

export function validarTipoCadastro(valor) {
  if (!Object.values(TIPO_CADASTRO_FISCAL).includes(valor)) {
    throw new ErroValidacao('Tipo de cadastro inválido.', 'TIPO_INVALIDO');
  }
  return valor;
}

export function validarInteiroPositivo(valor, nome) {
  if (!Number.isInteger(valor) || valor < 0 || valor > 10_000_000) {
    throw new ErroValidacao(`${nome} deve ser um número inteiro em centavos.`, 'VALOR_INVALIDO');
  }
  return valor;
}

/** Imagem em base64 (data URL ou puro), com limite de tamanho. */
export function validarImagemBase64(valor) {
  const texto = String(valor ?? '').replace(/^data:image\/(png|jpeg|webp);base64,/, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(texto)) {
    throw new ErroValidacao('Imagem inválida.', 'IMAGEM_INVALIDA');
  }
  if (Buffer.byteLength(texto, 'base64') > TAMANHO_MAX_IMAGEM_BYTES) {
    throw new ErroValidacao('Imagem acima de 2 MB.', 'IMAGEM_GRANDE');
  }
  return texto;
}

export function hojeSaoPaulo(agora = new Date()) {
  return agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
