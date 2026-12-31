import { PAPEL } from '../dominio/constantes.js';
import { ErroConflito, ErroNaoAutorizado, ErroValidacao } from '../dominio/erros.js';
import { hashCpf, assinarSessao, gerarHashSenha, lerSessao, verificarSenha } from '../infra/seguranca.js';
import { validarCpf, validarSenha, validarTexto } from '../dominio/validacoes.js';

const MENSAGEM_LOGIN = 'Login ou senha inválidos.';

/** Login de fiscal (CPF + senha), de coordenador e da equipe FCC (login + senha), e sessões assinadas. */
export class ServicoAutenticacao {
  constructor({ banco, config, auditoria }) {
    this.banco = banco;
    this.config = config;
    this.auditoria = auditoria;
    this.usuarios = banco.colecao('usuarios');
    this.fiscais = banco.colecao('fiscais');
  }

  async loginFiscal(cpf, senha) {
    let cpfLimpo;
    try {
      cpfLimpo = validarCpf(cpf);
    } catch {
      throw new ErroNaoAutorizado(MENSAGEM_LOGIN);
    }
    const fiscal = this.fiscais.buscarUm((f) => f.cpfHash === hashCpf(cpfLimpo, this.config.segredo));
    if (!fiscal || !(await verificarSenha(senha, fiscal.senhaHash))) {
      throw new ErroNaoAutorizado(MENSAGEM_LOGIN);
    }
    return this.emitirSessao({ sub: fiscal.id, papel: PAPEL.FISCAL });
  }

  async loginUsuario(login, senha) {
    const usuario = this.usuarios.buscarUm((u) => u.login === String(login ?? '').trim().toLowerCase());
    if (!usuario || !(await verificarSenha(senha, usuario.senhaHash))) {
      throw new ErroNaoAutorizado(MENSAGEM_LOGIN);
    }
    return this.emitirSessao({ sub: usuario.id, papel: usuario.papel, unidadeId: usuario.unidadeId ?? null });
  }

  emitirSessao(dados) {
    const token = assinarSessao(dados, this.config.segredo, this.config.duracaoSessaoSeg);
    return { token, duracaoSeg: this.config.duracaoSessaoSeg };
  }

  /** Converte o token do cabeçalho em um "principal" (quem está logado). Nunca confia só no token: confere a conta. */
  autenticar(token) {
    const dados = lerSessao(token, this.config.segredo);
    if (!dados) throw new ErroNaoAutorizado('Sessão inválida ou expirada. Entre novamente.');
    if (dados.papel === PAPEL.FISCAL) {
      const fiscal = this.fiscais.buscarPorId(dados.sub);
      if (!fiscal) throw new ErroNaoAutorizado('Sessão inválida.');
      return { id: fiscal.id, papel: PAPEL.FISCAL, unidadeId: null };
    }
    const usuario = this.usuarios.buscarPorId(dados.sub);
    if (!usuario) throw new ErroNaoAutorizado('Sessão inválida.');
    return { id: usuario.id, papel: usuario.papel, unidadeId: usuario.unidadeId ?? null };
  }

  /** Cria usuário coordenador ou da equipe FCC. Usado pelo script de seed e pela equipe FCC. */
  async criarUsuario(ator, { login, senha, papel, unidadeId, nome }) {
    if (![PAPEL.COORDENADOR, PAPEL.EQUIPE_FCC].includes(papel)) {
      throw new ErroValidacao('Papel inválido para usuário.', 'PAPEL_INVALIDO');
    }
    if (papel === PAPEL.COORDENADOR && !unidadeId) {
      throw new ErroValidacao('Coordenador precisa de uma unidade.', 'UNIDADE_OBRIGATORIA');
    }
    const loginNormalizado = String(login ?? '').trim().toLowerCase();
    if (this.usuarios.buscarUm((u) => u.login === loginNormalizado)) {
      throw new ErroConflito('Login já existe.', 'LOGIN_DUPLICADO');
    }
    const usuario = this.usuarios.inserir({
      login: loginNormalizado,
      nome: validarTexto(nome, { nome: 'Nome', min: 3, max: 120 }),
      email: null,
      senhaHash: await gerarHashSenha(validarSenha(senha)),
      papel,
      unidadeId: unidadeId ?? null,
    });
    this.auditoria.registrar({ ator, acao: 'USUARIO_CRIADO', entidade: 'usuario', entidadeId: usuario.id, detalhes: { papel } });
    await this.banco.persistir();
    return { id: usuario.id, login: usuario.login, papel, unidadeId: usuario.unidadeId };
  }
}

