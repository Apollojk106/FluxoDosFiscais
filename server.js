import { carregarConfig } from './src/config.js';
import { criarApp } from './src/app.js';

const config = carregarConfig();
const app = await criarApp({ config });

app.listen(config.porta, () => {
  console.log(`FluxoDosFiscais rodando em ${config.urlPublica} (porta ${config.porta})`);
});
