/**
 * Claude Code falso para o teste automático: responde a --version, auth status e
 * a um pedido -p com stream-json, devolvendo uma nota que segue o --json-schema.
 * Grava em IDEATHON_CLAUDE_LOG o pedido recebido e os arquivos da pasta.
 */
const fs = require('node:fs')
const args = process.argv.slice(2)
if (args.includes('--version')) { console.log('9.9.9 (Claude Code)'); process.exit(0) }
if (args[0] === 'auth') { console.log(JSON.stringify({ loggedIn: true, authMethod: 'claude.ai' })); process.exit(0) }
let entrada = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (d) => { entrada += d })
process.stdin.on('end', () => {
  const esquema = JSON.parse(args[args.indexOf('--json-schema') + 1])
  const arquivos = fs.readdirSync(process.cwd())
  if (process.env.IDEATHON_CLAUDE_LOG) fs.writeFileSync(process.env.IDEATHON_CLAUDE_LOG, JSON.stringify({ args, entrada, arquivos }))
  const linha = (o) => process.stdout.write(JSON.stringify(o) + '\n')
  linha({ type: 'system', subtype: 'init', model: 'modelo-de-teste', tools: ['Read', 'StructuredOutput'] })
  for (const a of arquivos) linha({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: `${process.cwd()}/${a}` } }] } })
  linha({ type: 'assistant', message: { content: [{ type: 'text', text: 'Li o material e comparei com a rubrica.' }] } })
  if (esquema.properties.ordem) {
    // Desempate: devolve os projetos na ordem inversa da recebida, cada um com um critério.
    const ids = [...esquema.properties.ordem.items.properties.projeto.enum].reverse()
    const dados = { resumo: 'Decidiu a clareza do vídeo.', ordem: ids.map((id, i) => ({ projeto: id, criterio: `Critério de teste ${i + 1} para ${id}.` })) }
    linha({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'StructuredOutput', input: dados }] } })
    setTimeout(() => linha({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(dados), structured_output: dados }), 300)
    return
  }
  const crit = esquema.properties.criterios.items.properties
  const dados = {
    resumo: 'Resumo do Claude Code de teste.',
    criterios: crit.criterioId.enum.map((id) => ({ criterioId: id, nivel: 3, itensAtendidos: crit.itensAtendidos.items.enum ?? [], zerado: false, notaDesempate: 7, justificativa: 'Teste automático.' })),
  }
  linha({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'StructuredOutput', input: dados }] } })
  setTimeout(() => linha({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(dados), structured_output: dados }), 300)
})
