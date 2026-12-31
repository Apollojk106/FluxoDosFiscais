import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Banco em arquivo JSON local (desenvolvimento). Escrita atômica: grava um .tmp e renomeia.
 * Não funciona na Vercel (sistema de arquivos somente leitura).
 */
export class ArmazenamentoArquivo {
  constructor(caminho) {
    this.caminho = caminho;
  }

  async carregar() {
    try {
      return JSON.parse(await readFile(this.caminho, 'utf8'));
    } catch (erro) {
      if (erro.code === 'ENOENT') return null;
      throw erro;
    }
  }

  async salvar(documento) {
    await mkdir(path.dirname(this.caminho), { recursive: true });
    const temporario = `${this.caminho}.tmp`;
    await writeFile(temporario, JSON.stringify(documento, null, 2), 'utf8');
    await rename(temporario, this.caminho);
  }
}
