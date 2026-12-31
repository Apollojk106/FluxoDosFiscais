import { carregarConfig } from '../src/config.js';
import { criarApp } from '../src/app.js';

/**
 * Entrada da Vercel (função serverless). A app é criada uma vez e reaproveitada
 * entre requisições da mesma instância.
 */
const appPromise = criarApp({ config: carregarConfig() });

export default async function handler(req, res) {
  const app = await appPromise;
  return app(req, res);
}
