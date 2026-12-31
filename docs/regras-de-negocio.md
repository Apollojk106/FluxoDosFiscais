# Regras de negócio (resumo)

## Papéis
- **Fiscal**: lê o QR da sala, faz pré-cadastro (ou é cadastrado pelo coordenador), envia check-in, completa dados de recebimento.
- **Coordenador**: vê só a própria unidade. Confirma presença, define função/sala/períodos, inicia e aceita trocas entre colégios, emite relatório da unidade.
- **Equipe FCC**: vê todas as unidades. Cria unidades, destrava trocas, gera o relatório financeiro e notifica cadastros pendentes.

## Check-in e presença
- Check-in **uma vez por dia** (vale para todos os períodos).
- Fluxo: `AUSENTE → CHECKIN_SOLICITADO → PRESENTE ↔ TROCA_COLEGIO_PENDENTE → FINALIZADO`.
- Presença só vira `PRESENTE` com confirmação do coordenador da unidade (dupla validação).
- Trocar só a **sala** não muda o estado: é realocação, registrada na auditoria.

## QR Code
- Token **rotativo** (janela de `JANELA_QR_SEG`, padrão 300 s). A janela anterior também vale para não cortar quem já estava lendo.
- A folha da sala mostra o token atual (`GET /api/gestao/unidades/:id/qr-atual`).

## Troca entre colégios
- Origem inicia → fiscal fica `TROCA_COLEGIO_PENDENTE`.
- Destino aceita → fiscal vai para `PRESENTE` na nova unidade, **sala zerada**.
- Expira em `EXPIRACAO_TROCA_MIN` (padrão 45 min) → volta a `PRESENTE` na origem. A expiração é checada ao consultar as filas (não há cron na Vercel).
- Origem pode cancelar; equipe FCC pode forçar.

## Pagamento
- Estado financeiro: `AGUARDANDO_DADOS → APROVADO_PAGAMENTO` (só avança).
- Aprovado quando: presença confirmada + função definida + cadastro completo + não está em troca.
- Valor = tabela da unidade por função e período. `INTEGRAL` substitui os demais períodos.
- Relatório separa `aprovadoParaPagamento` e `aguardandoDadosDoFiscal`.

## Dados sensíveis
- CPF: guardado como HMAC (busca) + 2 últimos dígitos (exibição). Nunca em texto puro.
- Senhas: scrypt com sal.
- Auditoria: quem fez o quê; sem CPF, selfie ou dados bancários nos detalhes.
