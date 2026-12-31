import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarConfig } from './config.js';
import { montarServicos } from './composicao.js';
import { criarRotasApi } from './rotas/index.js';
import { tratarErros } from './middlewares/erros.js';

const PASTA_PUBLICA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * Monta a aplicação Express. Recebe os serviços prontos (para testes) ou os cria a partir da configuração.
 */
export async function criarApp({ config = carregarConfig(), servicos } = {}) {
  const s = servicos ?? (await montarServicos(config));
  const app = express();
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          frameSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
        },
      },
      strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true, preload: true },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      xFrameOptions: { action: 'deny' },
    }),
  );

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    // Somente o próprio domínio; nunca '*'.
    res.setHeader('Access-Control-Allow-Origin', new URL(config.urlPublica).origin);
    next();
  });

  // Corpo pequeno: a foto (quando ligada) é limitada a 2 MB em base64.
  app.use(express.json({ limit: '3mb' }));
  app.use(express.static(PASTA_PUBLICA, { dotfiles: 'ignore', index: 'index.html' }));
  app.use('/api', criarRotasApi(s));
  app.use(tratarErros());

  return app;
}
