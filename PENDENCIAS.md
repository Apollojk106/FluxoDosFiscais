# Pendências — confirmar com o dono do processo (FCC)

Decisões que mudam o código e ainda não foram respondidas:

1. **Regra de pagamento**: valor fixo por dia, ou somado por período e função? (hoje: soma por período, `INTEGRAL` substitui)
2. **Campos para liberar pagamento**: PIX, conta bancária, PIS/INSS são obrigatórios? (hoje: PIX ou conta; PIS/INSS opcional)
3. **QR Code**: só folha impressa, ou também tela na sala? (hoje: token rotativo, válido por 5 min; a tela ou a folha mostram o mesmo token)
4. **Biometria**: sem reconhecimento facial, o check-in depende só do QR + confirmação do coordenador. Ligar a biometria exige: provedor de prova de vida (liveness), decisão de LGPD e espaço para as fotos (não há no Vercel).
5. **Primeiro acesso do fiscal cadastrado pelo coordenador**: hoje o coordenador recebe um código de 6 dígitos (válido 2 h, bloqueado após 5 erros, e pode ser renovado) e o fiscal define a senha. Confirmar se é esse o fluxo.
6. **Valor de transferência**: ao trocar de colégio, o valor usa a tabela da unidade atual. Confirmar se é a da unidade de destino ou a da origem.

## LGPD (antes de dados reais)
- Termo de consentimento no primeiro acesso: **não implementado**.
- Criptografia em repouso: depende do banco escolhido. O Vercel Blob de teste é privado, mas não é o banco de produção.
- Prazo de retenção após o pagamento: **não definido**.
- Exclusão/anonimização a pedido do fiscal: **não implementada**.
- Política de privacidade e canal do encarregado (DPO): **não feitos**.

## Operação
- Notificações (e-mail, SMS, WhatsApp): só registram no log. Falta escolher o provedor de cada canal.
- Fila assíncrona de disparos: **não implementada** (hoje o envio é direto).
- Fila offline no navegador do fiscal (rede instável): **não implementada**.
- Limite de tentativas de login: **não implementado** (fazer antes de ir ao ar).
- Simulado de carga com centenas de check-ins: **não feito**.

## Telas
- As 11 telas do Stitch foram exportadas para `docs/stitch-referencia/`. Ainda **não** foram transformadas em páginas. Hoje `public/` tem só uma página de status.
