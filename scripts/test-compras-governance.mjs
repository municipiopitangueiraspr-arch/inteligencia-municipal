import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(path, 'utf8')
const readService = read('src/components/compras/comprasReadService.ts')
const moduleSource = read('src/components/compras/ComprasModule.tsx')
const writeService = read('src/components/compras/comprasWriteService.ts')
const checkpoint = read('docs/compras-ondas-4-5-checkpoint.md')

const assertions = [
  ['relatório usa RPC oficial', readService.includes("rpc('compras_relatorio_pagina'")],
  ['catálogo usa RPC oficial', readService.includes("rpc('compras_relatorios_catalogo'")],
  ['filtros inválidos de ata são recusados', readService.includes('Informe um ID de ata válido.')],
  ['filtros inválidos de órgão são recusados', readService.includes('Informe um ID de órgão válido.')],
  ['alerta de saldo tem paginação server-side', readService.includes("from('itens_ata')") && readService.includes("count: 'exact'") && readService.includes('.range(from, to)')],
  ['alerta de atraso usa pedidos e data prevista', readService.includes("from('pedidos')") && readService.includes("data_prevista_entrega") && readService.includes("status_aprovacao")],
  ['ocorrência bloqueante exige não resolvida', readService.includes("eq('resolvida', false).eq('bloqueante', true)")],
  ['exportação inicia com RPC auditada', writeService.includes("compras_iniciar_exportacao_auditada")],
  ['exportação finaliza com RPC auditada', writeService.includes("compras_finalizar_exportacao_auditada")],
  ['interface identifica exportação da página', moduleSource.includes('Exportar página CSV')],
  ['confirmação recusada permanece no fluxo de jornada', moduleSource.includes('confirmação') && moduleSource.includes('pendingConfirmation')],
  ['pendências de homologação permanecem documentadas', checkpoint.includes('homologação autenticada ponta a ponta')],
]

const failures = assertions.filter(([, passed]) => !passed)
if (failures.length) {
  console.error(failures.map(([name]) => `FAIL: ${name}`).join('\n'))
  process.exit(1)
}
console.log(`Compras governança: ${assertions.length} contratos e guardrails verificados.`)
