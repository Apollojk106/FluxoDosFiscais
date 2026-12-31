import { ErroIndisponivel } from '../dominio/erros.js';

const CAMINHO = 'fluxo-dos-fiscais/banco.json';

/**
 * Vercel Blob usado como banco de TESTE. Só ativar com ARMAZENAMENTO=blob.
 * Os arquivos são privados. Não usar com dados reais de fiscais (CPF, selfie, dados bancários)
 * até o PENDENCIAS.md de LGPD ser resolvido.
 */
export class ArmazenamentoBlob {
  constructor({ token, sdk }) {
    if (!token) throw new ErroIndisponivel('BLOB_READ_WRITE_TOKEN não configurado.', 'BLOB_SEM_TOKEN');
    this.token = token;
    this.sdk = sdk;
  }

  static async criar({ token }) {
    const sdk = await import('@vercel/blob');
    return new ArmazenamentoBlob({ token, sdk });
  }

  async carregar() {
    const resultado = await this.sdk.get(CAMINHO, {
      access: 'private',
      useCache: false,
      token: this.token,
    });
    if (!resultado) return null;
    return JSON.parse(await new Response(resultado.stream).text());
  }

  async salvar(documento) {
    await this.sdk.put(CAMINHO, JSON.stringify(documento), {
      access: 'private',
      contentType: 'application/json',
      allowOverwrite: true,
      addRandomSuffix: false,
      token: this.token,
    });
  }
}
