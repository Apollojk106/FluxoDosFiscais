// Verifica se o serviço responde. Sem script inline (CSP: script-src 'self').
(async () => {
  const alvo = document.getElementById('estado-servico');
  try {
    const resposta = await fetch('/api/saude', { headers: { Accept: 'application/json' } });
    const dados = await resposta.json();
    alvo.textContent = dados.ok ? 'Serviço no ar.' : 'Serviço com problema.';
  } catch {
    alvo.textContent = 'Não foi possível falar com o serviço.';
  }
})();
