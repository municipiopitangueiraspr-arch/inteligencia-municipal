# Checkpoint — Onda 5: confiança e auditoria

Data: 15/12/2026

## Entrega desta fatia

A abertura do módulo de compras agora consulta a jornada ativa persistida por `compras_obter_jornada_ativa`. Quando existe uma jornada ainda válida, a interface exibe o tipo e a etapa, oferece retomada e permite descarte explícito usando a transição persistida de cancelamento.

Ao retomar uma jornada de criação de pedido, `OrderJourneyPanel` restaura os dados coletados — número, ata, fornecedor, unidades, itens, logística, justificativa e observações — e reabre na etapa correspondente. A operação continua exigindo validação e confirmação antes da RPC oficial; nenhuma regra de saldo, escopo ou estado foi duplicada no frontend.

Jornadas de edição não são convertidas em uma nova criação. Elas permanecem visíveis como jornada ativa até que o pedido correspondente seja aberto no detalhe, evitando risco de duplicidade.

## Validação executada

- `npm install --no-audit --no-fund`
- `npm run build` — aprovado
- `npm run lint` — código de saída 0; permanecem avisos preexistentes do repositório
- `git diff --check` — aprovado

## Evidências ainda necessárias antes de declarar a onda concluída

A homologação autenticada ponta a ponta continua pendente porque este workspace não possui credenciais nem fixtures privadas. Ainda é necessário executar com duas contas de teste:

1. retomada após recarregar a página;
2. isolamento RLS entre municípios;
3. concorrência em edição do mesmo pedido;
4. repetição da mesma operação com a mesma chave de requisição;
5. conferência do evento de auditoria após cada gravação;
6. expiração e cancelamento da jornada;
7. comportamento de usuário sem permissão.

Esses itens não foram simulados nem declarados como concluídos.
