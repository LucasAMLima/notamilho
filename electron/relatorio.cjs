/**
 * Relatório de avaliações em PDF: o app manda o HTML pronto (sem scripts, texto escapado em src/lib/relatorio.ts),
 * que é aberto numa janela invisível, sem JavaScript e sem rede, e impresso em PDF (A4) pelo próprio Chromium.
 */
const { BrowserWindow } = require('electron')

const LIMITE_HTML = 20 * 1024 * 1024

const rodape = `<div style="width:100%;font-family:'Segoe UI',system-ui,sans-serif;font-size:7.5pt;color:#7d7868;padding:0 14mm;display:flex;justify-content:space-between">
  <span>Ideathon · Relatório de avaliações</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`

/** Gera o PDF (Buffer) a partir do HTML do relatório. */
async function gerarPdf(html) {
  if (typeof html !== 'string' || !html.startsWith('<!DOCTYPE html>') || html.length > LIMITE_HTML) throw new Error('Relatório inválido.')
  const j = new BrowserWindow({
    show: false, width: 900, height: 1200,
    // Sessão própria, só na memória: o bloqueio de rede abaixo não afeta a janela do app.
    webPreferences: { partition: 'relatorio', javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true },
  })
  try {
    const wc = j.webContents
    // Nada sai da janela: sem navegação, sem janelas novas, sem requisições (o HTML não usa nenhuma).
    wc.on('will-navigate', (e) => e.preventDefault())
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'file://*/*'] }, (_d, cb) => cb({ cancel: true }))
    await j.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(html, 'utf8').toString('base64')}`)
    return await wc.printToPDF({
      pageSize: 'A4', printBackground: true,
      margins: { top: 0.55, bottom: 0.65, left: 0.55, right: 0.55 },
      displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: rodape,
    })
  } finally {
    if (!j.isDestroyed()) j.destroy()
  }
}

module.exports = { gerarPdf }
