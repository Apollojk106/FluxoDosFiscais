import { randomInt } from 'node:crypto';
import { ESTADO_FINANCEIRO, ESTADO_OPERACIONAL } from '../dominio/estados.js';
import { TIPO_CADASTRO_FISCAL } from '../dominio/constantes.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../dominio/erros.js';
import {
  hojeSaoPaulo,
  validarCpf,
  validarEmail,
  validarImagemBase64,
  validarSenha,
  validarTelefone,
  validarTexto,
} from '../dominio/validacoes.js';
import { exigirPodeVerUnidade } from '../dominio/permissoes.js';
import { gerarHashSenha, hashCpf, hmac } from '../infra/seguranca.js';

const MINUTOS_VALIDADE_CODIGO = 120;
const MAX_TENTATIVAS_CODIGO = 5;

/** Cadastro e dados do fiscal: pré-cadastro rápido, cadastro assistido, ativação, dados de pagamento e foto. */
export class ServicoFiscais {
  constructor({ banco, config, auditoria, unidades, financeiro, verificadorFacial }) {
    this.banco = banco;
    this.config = config;
    this.auditoria = auditoria;
    this.unidades = unidades;
    this.financeiro = financeiro;
    this.verificadorFacial = verificadorFacial;
    this.fiscais = banco.colecao('fiscais');
    this.alocacoes = banco.colecao('alocacoes');
  }

  /** Visão pública do fiscal: nunca devolve hash de senha, CPF completo ou dados bancários. */
  visao(fiscal) {
    return {
      id: fiscal.id,
      nome: fiscal.nome,
      cpfFinal: fiscal.cpfFinal,
      email: fiscal.email,
      telefone: fiscal.telefone,
      tipo: fiscal.tipo,
      cadastroCompleto: fiscal.cadastroCompleto,
      temFotoReferencia: Boolean(fiscal.fotoReferenciaChave),
    };
  }

  /** Fiscal se cadastra sozinho após escanear o QR da unidade (tipo INCLUSAO). */
  async preCadastroRapido({ unidadeId, qrToken, nome, cpf, email, telefone, senha }) {
    this.unidades.exigirTokenQr(unidadeId, qrToken);
    const cpfLimpo = validarCpf(cpf);
    const cpfHash = hashCpf(cpfLimpo, this.config.segredo);
    const existente = this.fiscais.buscarUm((f) => f.cpfHash === cpfHash);
    // Nunca reaproveitar um cadastro existente aqui: CPF + QR não provam quem é a pessoa.
    if (existente) {
      throw existente.senhaHash
        ? new ErroConflito('Já existe cadastro com este CPF. Entre com CPF e senha.', 'CPF_JA_CADASTRADO')
        : new ErroConflito('Este CPF já está cadastrado. Peça o código de ativação ao coordenador.', 'ATIVACAO_NECESSARIA');
    }

    const dados = {
      nome: validarTexto(nome, { nome: 'Nome', min: 3, max: 120 }),
      cpfHash,
      cpfFinal: cpfLimpo.slice(-2),
      email: validarEmail(email),
      telefone: validarTelefone(telefone),
      senhaHash: await gerarHashSenha(validarSenha(senha)),
      tipo: TIPO_CADASTRO_FISCAL.INCLUSAO,
      cadastroCompleto: false,
      pagamento: null,
      fotoReferenciaChave: null,
    };
    const fiscal = this.fiscais.inserir(dados);
    const alocacao = this.garantirAlocacaoHoje(fiscal.id, unidadeId);

    this.auditoria.registrar({ ator: { id: fiscal.id, papel: 'FISCAL' }, acao: 'PRE_CADASTRO_RAPIDO', entidade: 'fiscal', entidadeId: fiscal.id, detalhes: { unidadeId } });
    await this.banco.persistir();
    return { fiscal: this.visao(fiscal), alocacaoId: alocacao.id };
  }

  /**
   * Coordenador cadastra fiscal sem celular. Devolve um código de ativação de uso único,
   * que o coordenador repassa ao fiscal. Só o hash do código fica guardado.
   */
  async preCadastroAssistido(usuario, { unidadeId, nome, cpf, email, telefone }) {
    const cpfLimpo = validarCpf(cpf);
    const cpfHash = hashCpf(cpfLimpo, this.config.segredo);
    if (this.fiscais.buscarUm((f) => f.cpfHash === cpfHash)) {
      throw new ErroConflito('Já existe fiscal com este CPF.', 'CPF_JA_CADASTRADO');
    }
    const { codigo, campos } = this.novoCodigoAtivacao(cpfHash);
    const fiscal = this.fiscais.inserir({
      nome: validarTexto(nome, { nome: 'Nome', min: 3, max: 120 }),
      cpfHash,
      cpfFinal: cpfLimpo.slice(-2),
      email: email ? validarEmail(email) : null,
      telefone: telefone ? validarTelefone(telefone) : null,
      senhaHash: null,
      ...campos,
      tipo: TIPO_CADASTRO_FISCAL.INCLUSAO,
      cadastroCompleto: false,
      pagamento: null,
      fotoReferenciaChave: null,
    });
    const alocacao = this.garantirAlocacaoHoje(fiscal.id, unidadeId);
    this.auditoria.registrar({ ator: usuario, acao: 'PRE_CADASTRO_ASSISTIDO', entidade: 'fiscal', entidadeId: fiscal.id, detalhes: { unidadeId } });
    await this.banco.persistir();
    return { fiscal: this.visao(fiscal), alocacaoId: alocacao.id, codigoAtivacao: codigo, validoPorMinutos: MINUTOS_VALIDADE_CODIGO };
  }

  /** Coordenador gera outro código quando o anterior venceu ou foi bloqueado. O anterior deixa de valer. */
  async renovarCodigoAtivacao(usuario, alocacaoId) {
    const alocacao = this.alocacoes.buscarPorIdOuFalhar(alocacaoId, 'Alocação não encontrada.');
    exigirPodeVerUnidade(usuario, alocacao.unidadeId);
    const fiscal = this.buscarFiscal(alocacao.fiscalId);
    if (fiscal.senhaHash) {
      throw new ErroConflito('Este fiscal já ativou o acesso.', 'ACESSO_JA_ATIVADO');
    }
    const { codigo, campos } = this.novoCodigoAtivacao(fiscal.cpfHash);
    this.fiscais.atualizar(fiscal.id, campos);
    this.auditoria.registrar({ ator: usuario, acao: 'CODIGO_ATIVACAO_RENOVADO', entidade: 'fiscal', entidadeId: fiscal.id });
    await this.banco.persistir();
    return { codigoAtivacao: codigo, validoPorMinutos: MINUTOS_VALIDADE_CODIGO };
  }

  novoCodigoAtivacao(cpfHash) {
    const codigo = String(randomInt(100_000, 1_000_000));
    return {
      codigo,
      campos: {
        codigoAtivacaoHash: this.hashCodigo(cpfHash, codigo),
        codigoAtivacaoExpiraEm: new Date(Date.now() + MINUTOS_VALIDADE_CODIGO * 60_000).toISOString(),
        codigoAtivacaoTentativas: 0,
      },
    };
  }

  hashCodigo(cpfHash, codigo) {
    return hmac(`ativacao:${cpfHash}:${codigo}`, this.config.segredo);
  }

  /** Fiscal de lista (ou assistido) define a senha com o código de ativação. */
  async ativarAcesso({ cpf, codigo, senha }) {
    const cpfLimpo = validarCpf(cpf);
    const fiscal = this.fiscais.buscarUm((f) => f.cpfHash === hashCpf(cpfLimpo, this.config.segredo));
    const senhaValida = validarSenha(senha);
    const utilizavel = fiscal?.codigoAtivacaoHash
      && new Date(fiscal.codigoAtivacaoExpiraEm) > new Date()
      && fiscal.codigoAtivacaoTentativas < MAX_TENTATIVAS_CODIGO;
    const codigoOk = utilizavel && fiscal.codigoAtivacaoHash === this.hashCodigo(fiscal.cpfHash, String(codigo));
    if (!codigoOk) {
      if (utilizavel) {
        this.fiscais.atualizar(fiscal.id, { codigoAtivacaoTentativas: fiscal.codigoAtivacaoTentativas + 1 });
        await this.banco.persistir();
      }
      throw new ErroValidacao('Código de ativação inválido ou vencido.', 'CODIGO_ATIVACAO_INVALIDO');
    }
    // Invalida o código antes do await, para não ser usado duas vezes ao mesmo tempo.
    this.fiscais.atualizar(fiscal.id, { codigoAtivacaoHash: null, codigoAtivacaoExpiraEm: null });
    this.fiscais.atualizar(fiscal.id, { senhaHash: await gerarHashSenha(senhaValida) });
    this.auditoria.registrar({ ator: { id: fiscal.id, papel: 'FISCAL' }, acao: 'ACESSO_ATIVADO', entidade: 'fiscal', entidadeId: fiscal.id });
    await this.banco.persistir();
    return this.visao(this.fiscais.buscarPorId(fiscal.id));
  }

  /** Fiscal completa dados de recebimento. Só depois disso o pagamento pode ser liberado. */
  async completarCadastro(fiscalId, dados) {
    const fiscal = this.buscarFiscal(fiscalId);
    const pagamento = validarDadosPagamento(dados);
    this.fiscais.atualizar(fiscal.id, { pagamento, cadastroCompleto: true, nome: validarTexto(dados.nomeCompleto ?? fiscal.nome, { nome: 'Nome completo', min: 3, max: 120 }) });
    this.financeiro.recalcularDoFiscal(fiscal.id);
    this.auditoria.registrar({ ator: { id: fiscal.id, papel: 'FISCAL' }, acao: 'CADASTRO_COMPLETO', entidade: 'fiscal', entidadeId: fiscal.id });
    await this.banco.persistir();
    return this.visao(this.buscarFiscal(fiscal.id));
  }

  /**
   * Guarda a foto de referência no banco. DESATIVADO por padrão: o verificador
   * facial lança erro e nada é gravado (ver fabricas/reconhecimentoFacialFabrica.js).
   */
  async cadastrarFotoReferencia(fiscalId, imagem) {
    const fiscal = this.buscarFiscal(fiscalId);
    const imagemValida = validarImagemBase64(imagem);
    const chave = await this.verificadorFacial.cadastrarReferencia({ fiscalId: fiscal.id, imagemBase64: imagemValida });
    this.fiscais.atualizar(fiscal.id, { fotoReferenciaChave: chave });
    this.auditoria.registrar({ ator: { id: fiscal.id, papel: 'FISCAL' }, acao: 'FOTO_REFERENCIA_CADASTRADA', entidade: 'fiscal', entidadeId: fiscal.id });
    await this.banco.persistir();
    return this.visao(this.buscarFiscal(fiscal.id));
  }

  /** Perfil do fiscal com as alocações de hoje (função, sala, estado). */
  perfil(fiscalId) {
    const fiscal = this.buscarFiscal(fiscalId);
    const alocacoes = this.alocacoes
      .listar((a) => a.fiscalId === fiscal.id && a.data === hojeSaoPaulo())
      .map((a) => ({
        id: a.id,
        unidade: this.unidades.obter(a.unidadeId).nome,
        estadoOperacional: a.estadoOperacional,
        estadoFinanceiro: a.estadoFinanceiro,
        funcao: a.funcao,
        sala: a.sala,
        periodos: a.periodos,
      }));
    return { ...this.visao(fiscal), alocacoes };
  }

  buscarFiscal(fiscalId) {
    const fiscal = this.fiscais.buscarPorId(fiscalId);
    if (!fiscal) throw new ErroNaoEncontrado('Fiscal não encontrado.');
    return fiscal;
  }

  garantirAlocacaoHoje(fiscalId, unidadeId) {
    const data = hojeSaoPaulo();
    const existente = this.alocacoes.buscarUm((a) => a.fiscalId === fiscalId && a.unidadeId === unidadeId && a.data === data);
    if (existente) return existente;
    return this.alocacoes.inserir({
      fiscalId,
      unidadeId,
      data,
      estadoOperacional: ESTADO_OPERACIONAL.AUSENTE,
      estadoFinanceiro: ESTADO_FINANCEIRO.AGUARDANDO_DADOS,
      funcao: null,
      sala: null,
      periodos: [],
      checkinEm: null,
      checkinDia: null,
      biometria: null,
      presencaConfirmadaEm: null,
      confirmadoPorId: null,
      valorCentavos: 0,
    });
  }
}

/** Dados de recebimento: PIX ou conta bancária. PIS/INSS fica opcional até decisão (ver PENDENCIAS.md). */
export function validarDadosPagamento(dados = {}) {
  if (dados.tipoRecebimento === 'PIX') {
    const chavePix = validarTexto(dados.chavePix, { nome: 'Chave Pix', min: 3, max: 77 });
    return { tipoRecebimento: 'PIX', chavePix };
  }
  if (dados.tipoRecebimento === 'CONTA') {
    return {
      tipoRecebimento: 'CONTA',
      banco: validarTexto(dados.banco, { nome: 'Banco', min: 3, max: 4 }),
      agencia: validarTexto(dados.agencia, { nome: 'Agência', min: 1, max: 10 }),
      conta: validarTexto(dados.conta, { nome: 'Conta', min: 1, max: 20 }),
      pisInss: dados.pisInss ? validarTexto(dados.pisInss, { nome: 'PIS/INSS', min: 5, max: 20 }) : null,
    };
  }
  throw new ErroValidacao('Escolha a forma de recebimento: PIX ou CONTA.', 'PAGAMENTO_INVALIDO');
}
