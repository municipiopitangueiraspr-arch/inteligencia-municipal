import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(path, 'utf8')
const readService = read('src/components/compras/comprasReadService.ts')
const moduleSource = read('src/components/compras/ComprasModule.tsx')
const writeService = read('src/components/compras/comprasWriteService.ts')
const queueMigration = read('supabase/migrations/202612160810_compras_alertas_queue.sql')
const auditMigration = read('supabase/migrations/202612160820_compras_alertas_audit.sql')
const auditOperationsMigration = read('supabase/migrations/2026121608205_compras_alertas_audit_operations.sql')
const taskPermissionsMigration = read('supabase/migrations/202612160830_compras_alertas_task_permissions.sql')
const taskEnforcementMigration = read('supabase/migrations/202612160831_compras_alertas_task_enforcement.sql')
const checkpoint = read('docs/compras-ondas-4-5-checkpoint.md')

const assertions = [
  ['relatório usa RPC oficial', readService.includes("rpc('compras_relatorio_pagina'")],
  ['catálogo usa RPC oficial', readService.includes("rpc('compras_relatorios_catalogo'")],
  ['filtros inválidos de ata são recusados', readService.includes('Informe um ID de ata válido.')],
  ['filtros inválidos de órgão são recusados', readService.includes('Informe um ID de órgão válido.')],
  ['fila persistida tem paginação server-side', readService.includes("from('compras_alertas')") && readService.includes("count: 'exact'") && readService.includes('.range(from, to)')],
  ['processador assíncrono usa deduplicação', queueMigration.includes('chave_deduplicacao') && queueMigration.includes('compras_processar_fila_alertas')],
  ['processador agenda execução no pg_cron', queueMigration.includes("compras-processar-fila-alertas") && queueMigration.includes("*/5 * * * *")],
  ['RLS restringe leitura ao município autorizado', queueMigration.includes('app_private.has_municipio_access(municipio_id)')],
  ['fila oferece marcação como lida', writeService.includes('compras_marcar_alerta_lida')],
  ['fila oferece resolução com observação', writeService.includes('compras_resolver_alerta')],
  ['audita criação e reabertura', auditMigration.includes('ALERTA_CRIADO') && auditMigration.includes('ALERTA_REABERTO')],
  ['audita leitura e resolução manual', auditMigration.includes('ALERTA_MARCADO_LIDO') && auditMigration.includes('ALERTA_RESOLVIDO_MANUALMENTE')],
  ['audita resolução automática', auditMigration.includes('ALERTA_RESOLVIDO_AUTOMATICAMENTE')],
  ['constraint permite operações semânticas da fila', auditOperationsMigration.includes('ALERTA_RESOLVIDO_AUTOMATICAMENTE')],
  ['catálogo possui consulta granular da fila', taskPermissionsMigration.includes("'compras.alertas.consultar'")],
  ['catálogo possui marcação granular como lido', taskPermissionsMigration.includes("'compras.alertas.marcar_lida'")],
  ['catálogo possui resolução granular', taskPermissionsMigration.includes("'compras.alertas.resolver'")],
  ['grants de tarefas têm tabela própria', taskPermissionsMigration.includes('create table if not exists public.municipal_assignment_tasks')],
  ['helper server-side resolve tarefa efetiva', taskPermissionsMigration.includes('municipal_user_has_task(p_task_id text)')],
  ['RPC de leitura exige tarefa de marcação', taskEnforcementMigration.includes("municipal_user_has_task('compras.alertas.marcar_lida')")],
  ['RPC de resolução exige tarefa de resolução', taskEnforcementMigration.includes("municipal_user_has_task('compras.alertas.resolver')")],
  ['policy aceita consulta ampla ou categoria', taskEnforcementMigration.includes("municipal_user_has_task('compras.alertas.consultar')") && taskEnforcementMigration.includes("compras.alertas.saldos_insuficientes") && taskEnforcementMigration.includes("compras.alertas.atrasos") && taskEnforcementMigration.includes("compras.alertas.ocorrencias_bloqueantes")],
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
