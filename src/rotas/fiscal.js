import { Router } from 'express';
import { exigirPapel } from '../middlewares/autenticacao.js';
import { PAPEL } from '../dominio/constantes.js';

/** Rotas do fiscal logado. */
export function criarRotasFiscal(s) {
  const r = Router();
  r.use(exigirPapel(PAPEL.FISCAL));

  r.get('/perfil', (req, res) => {
    res.json(s.fiscais.perfil(req.usuario.id));
  });

  r.put('/cadastro-completo', async (req, res) => {
    res.json(await s.fiscais.completarCadastro(req.usuario.id, req.body ?? {}));
  });

  r.post('/checkin', async (req, res) => {
    const { unidadeId, qrToken, selfie } = req.body ?? {};
    const alocacao = await s.presenca.checkin({ id: req.usuario.id }, { unidadeId, qrToken, selfie });
    res.status(201).json(alocacao);
  });

  // Desativado por padrão (RECONHECIMENTO_FACIAL_ATIVO=false): responde 503 sem gravar nada.
  r.post('/foto-referencia', async (req, res) => {
    res.json(await s.fiscais.cadastrarFotoReferencia(req.usuario.id, req.body?.imagem));
  });

  return r;
}
