import { criarArmazenamento } from './fabricas/armazenamentoFabrica.js';
import { criarCanalNotificacao } from './fabricas/notificacaoFabrica.js';
import { criarVerificadorFacial } from './fabricas/reconhecimentoFacialFabrica.js';
import { Banco } from './infra/banco.js';
import { ServicoAuditoria } from './servicos/auditoria.js';
import { ServicoAutenticacao } from './servicos/autenticacao.js';
import { ServicoFinanceiro } from './servicos/financeiro.js';
import { ServicoFiscais } from './servicos/fiscais.js';
import { ServicoNotificacoes } from './servicos/notificacoes.js';
import { ServicoPresenca } from './servicos/presenca.js';
import { ServicoTrocas } from './servicos/trocas.js';
import { ServicoUnidades } from './servicos/unidades.js';

/**
 * Raiz de composição: é o único lugar que decide quais implementações concretas usar.
 * Os serviços recebem as dependências prontas (injeção), o que facilita testes.
 */
export async function montarServicos(config, { logger = console } = {}) {
  const banco = await Banco.abrir(await criarArmazenamento(config));
  const canais = new Map(config.canaisNotificacao.map((nome) => [nome, criarCanalNotificacao(nome, logger)]));
  const verificadorFacial = criarVerificadorFacial(config);

  const auditoria = new ServicoAuditoria(banco);
  const notificacoes = new ServicoNotificacoes({ banco, canais });
  const unidades = new ServicoUnidades({ banco, config, auditoria });
  const financeiro = new ServicoFinanceiro({ banco, config, auditoria, unidades, notificacoes });

  return {
    config,
    banco,
    auditoria,
    unidades,
    financeiro,
    fiscais: new ServicoFiscais({ banco, config, auditoria, unidades, financeiro, verificadorFacial }),
    presenca: new ServicoPresenca({ banco, auditoria, unidades, financeiro, verificadorFacial }),
    trocas: new ServicoTrocas({ banco, config, auditoria, unidades, financeiro }),
    autenticacao: new ServicoAutenticacao({ banco, config, auditoria }),
  };
}
