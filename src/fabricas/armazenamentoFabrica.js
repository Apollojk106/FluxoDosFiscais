import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArmazenamentoMemoria } from '../infra/armazenamento.js';
import { ArmazenamentoArquivo } from '../infra/armazenamentoArquivo.js';
import { ArmazenamentoBlob } from '../infra/armazenamentoBlob.js';
import { ErroValidacao } from '../dominio/erros.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Fábrica de armazenamento: escolhe a implementação pela configuração (ARMAZENAMENTO).
 *  - memoria: some ao reiniciar (testes automatizados)
 *  - arquivo: JSON local em dados/ (desenvolvimento)
 *  - blob: Vercel Blob, SOMENTE para testes na Vercel
 * Para um banco de produção, crie uma nova classe com carregar()/salvar() e registre aqui.
 */
const CRIADORES = Object.freeze({
  memoria: async () => new ArmazenamentoMemoria(),
  arquivo: async () => new ArmazenamentoArquivo(path.join(RAIZ, 'dados', 'banco.json')),
  blob: async (config) => ArmazenamentoBlob.criar({ token: config.blobToken }),
});

export async function criarArmazenamento(config) {
  const criador = CRIADORES[config.armazenamento];
  if (!criador) {
    throw new ErroValidacao(`ARMAZENAMENTO inválido: ${config.armazenamento}`, 'CONFIG_INVALIDA');
  }
  return criador(config);
}
