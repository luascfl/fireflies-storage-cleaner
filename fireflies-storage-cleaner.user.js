// ==UserScript==
// @name         Fireflies - Apagar reuniões do meu armazenamento
// @namespace    luascfl
// @version      2.1.0
// @description  Lista as reuniões que você hospeda ou organiza no Fireflies, mostra a contagem e apaga uma a uma após confirmação, respeitando o limite de 10 exclusões por minuto da API.
// @match        https://app.fireflies.ai/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @updateURL    https://raw.githubusercontent.com/luascfl/fireflies-storage-cleaner/main/fireflies-storage-cleaner.user.js
// @downloadURL  https://raw.githubusercontent.com/luascfl/fireflies-storage-cleaner/main/fireflies-storage-cleaner.user.js
// ==/UserScript==

(function () {
  'use strict';

  const API = 'https://api.fireflies.ai/graphql';
  const DELAY_MS = 6500; // deleteTranscript: limite de 10 por minuto
  const LIMITE_FREE_MIN = 400; // plano Free: 400 minutos de armazenamento por equipe

  function armazenamentoNaTela() {
    const texto = document.body.innerText || '';
    const m = texto.match(/([\d.,]+)\s*\/\s*([\d.,]+)\s*k?\s*mins/i);
    if (!m) return null;
    const usado = parseFloat(m[1].replace(/,/g, ''));
    let limite = parseFloat(m[2].replace(/,/g, ''));
    if (/k\s*mins/i.test(m[0]) && limite < 100) limite *= 1000;
    return { usado, limite, acima: Math.max(0, Math.round(usado - limite)) };
  }

  function minutosAcimaDoLimiteNaTela() {
    const texto = document.body ? document.body.innerText : '';
    const m = texto.match(/(\d+(?:[.,]\d+)?)\s*mins?\s+above plan limit/i) ||
      texto.match(/(\d+(?:[.,]\d+)?)\s*min(?:utos)?\s+acima do limite/i);
    return m ? parseFloat(m[1].replace(',', '.')) : null;
  }

  function pedirTexto(titulo, rotulo, tipo) {
    return new Promise((resolve) => {
      const fundo = document.createElement('div');
      fundo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100000;display:flex;align-items:center;justify-content:center';
      const caixa = document.createElement('div');
      caixa.style.cssText = 'background:#fff;color:#111;padding:20px;border-radius:12px;width:min(480px,90vw);font-family:sans-serif;box-shadow:0 8px 32px rgba(0,0,0,.35)';
      const h = document.createElement('div');
      h.textContent = titulo;
      h.style.cssText = 'font-weight:700;margin-bottom:8px;white-space:pre-wrap';
      const label = document.createElement('div');
      label.textContent = rotulo;
      label.style.cssText = 'font-size:13px;margin-bottom:8px;white-space:pre-wrap';
      const input = document.createElement('input');
      input.type = tipo || 'text';
      const sugestao = rotulo.match(/Sugestão[^:]*: (\d+) minutos/);
      if (sugestao) input.value = sugestao[1];
      input.style.cssText = 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;margin-bottom:12px';
      const linha = document.createElement('div');
      linha.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
      const cancelar = document.createElement('button');
      cancelar.textContent = 'Cancelar';
      const confirmar = document.createElement('button');
      confirmar.textContent = 'Confirmar';
      confirmar.style.cssText = 'background:#c0392b;color:#fff;border:none;padding:8px 16px;border-radius:8px;cursor:pointer;font-weight:600';
      cancelar.style.cssText = 'background:#eee;border:none;padding:8px 16px;border-radius:8px;cursor:pointer';
      function fechar(valor) { fundo.remove(); resolve(valor); }
      cancelar.addEventListener('click', () => fechar(null));
      confirmar.addEventListener('click', () => fechar(input.value));
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') fechar(input.value); });
      linha.append(cancelar, confirmar);
      caixa.append(h, label, input, linha);
      fundo.appendChild(caixa);
      document.body.appendChild(fundo);
      input.focus();
    });
  }

  function mostrarMensagem(titulo, texto) {
    return new Promise((resolve) => {
      const fundo = document.createElement('div');
      fundo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100000;display:flex;align-items:center;justify-content:center';
      const caixa = document.createElement('div');
      caixa.style.cssText = 'background:#fff;color:#111;padding:20px;border-radius:12px;width:min(520px,92vw);font-family:sans-serif;box-shadow:0 8px 32px rgba(0,0,0,.35)';
      const h = document.createElement('div');
      h.textContent = titulo;
      h.style.cssText = 'font-weight:700;margin-bottom:8px';
      const corpo = document.createElement('div');
      corpo.textContent = texto;
      corpo.style.cssText = 'font-size:13px;margin-bottom:16px;white-space:pre-wrap';
      const linha = document.createElement('div');
      linha.style.cssText = 'display:flex;justify-content:flex-end';
      const fechar = document.createElement('button');
      fechar.textContent = 'Fechar';
      fechar.style.cssText = 'background:#c0392b;color:#fff;border:none;padding:10px 16px;border-radius:8px;cursor:pointer;font-weight:700';
      fechar.addEventListener('click', () => { fundo.remove(); resolve(); });
      linha.appendChild(fechar);
      caixa.append(h, corpo, linha);
      fundo.appendChild(caixa);
      document.body.appendChild(fundo);
      fechar.focus();
    });
  }
  function confirmarAcao(titulo, texto) {
    return new Promise((resolve) => {
      const fundo = document.createElement('div');
      fundo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100000;display:flex;align-items:center;justify-content:center';
      const caixa = document.createElement('div');
      caixa.style.cssText = 'background:#fff;color:#111;padding:20px;border-radius:12px;width:min(520px,92vw);font-family:sans-serif;box-shadow:0 8px 32px rgba(0,0,0,.35)';
      const h = document.createElement('div');
      h.textContent = titulo;
      h.style.cssText = 'font-weight:700;margin-bottom:8px';
      const corpo = document.createElement('div');
      corpo.textContent = texto;
      corpo.style.cssText = 'font-size:13px;margin-bottom:16px;white-space:pre-wrap';
      const linha = document.createElement('div');
      linha.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
      const nao = document.createElement('button');
      nao.textContent = 'Não, cancelar';
      nao.style.cssText = 'background:#eee;border:none;padding:10px 16px;border-radius:8px;cursor:pointer';
      const sim = document.createElement('button');
      sim.textContent = 'Sim, apagar';
      sim.style.cssText = 'background:#c0392b;color:#fff;border:none;padding:10px 16px;border-radius:8px;cursor:pointer;font-weight:700';
      nao.addEventListener('click', () => { fundo.remove(); resolve(false); });
      sim.addEventListener('click', () => { fundo.remove(); resolve(true); });
      linha.append(nao, sim);
      caixa.append(h, corpo, linha);
      fundo.appendChild(caixa);
      document.body.appendChild(fundo);
      sim.focus();
    });
  }

  async function gql(apiKey, query, variables) {
    const res = await fetch(API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey,
      },
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json();
    if (json.errors && json.errors.length) {
      throw new Error(json.errors.map((e) => e.message).join(' | '));
    }
    return json.data;
  }

  async function getApiKey() {
    let key = GM_getValue('fireflies_api_key', '');
    if (!key) {
      key = await pedirTexto(
        'API key do Fireflies',
        'Cole sua API key (Settings, Developer settings). Ela fica salva só no Tampermonkey, neste navegador.',
        'password'
      );
      if (key) GM_setValue('fireflies_api_key', key.trim());
    }
    return key ? key.trim() : '';
  }

  async function listarMinhas(apiKey) {
    const me = await gql(apiKey, 'query { user { email name minutes_consumed num_transcripts } users { email name minutes_consumed num_transcripts } }');
    const meuEmail = (me.user.email || '').toLowerCase();
    const todas = [];
    let skip = 0;
    const limit = 50;
    for (;;) {
      const data = await gql(
        apiKey,
        'query($limit: Int, $skip: Int) { transcripts(limit: $limit, skip: $skip) { id title date host_email organizer_email duration } }',
        { limit, skip }
      );
      const batch = data.transcripts || [];
      todas.push(...batch);
      if (batch.length < limit) break;
      skip += limit;
    }
    // Só as que contam para o seu armazenamento: as que você hospeda ou organiza.
    const minhas = todas.filter(
      (t) =>
        (t.host_email || '').toLowerCase() === meuEmail ||
        (t.organizer_email || '').toLowerCase() === meuEmail
    );
    const equipe = me.users || [];
    const minutosEquipe = Math.round(equipe.reduce((soma, u) => soma + (u.minutes_consumed || 0), 0));
    return { meuEmail, total: todas.length, minhas, minutosConsumidos: me.user.minutes_consumed, numTranscripts: me.user.num_transcripts, equipe, minutosEquipe };
  }

  async function apagarTodas() {
    const apiKey = await getApiKey();
    if (!apiKey) return;

    let info;
    try {
      info = await listarMinhas(apiKey);
    } catch (e) {
      await mostrarMensagem('Fireflies', 'Erro ao listar reuniões: ' + e.message);
      return;
    }

    const { meuEmail, total, minhas, minutosConsumidos, minutosEquipe, equipe } = info;
    console.log('[Fireflies] conta', meuEmail, 'visíveis', total, 'minhas', minhas.length);
    console.table(minhas.map((t) => ({ titulo: t.title, data: t.date, host: t.host_email })));

    if (!minhas.length) {
      await mostrarMensagem('Fireflies', 'Nenhuma reunião sua encontrada. Nada para apagar.');
      return;
    }

    const meusMinutos = Math.round(minhas.reduce((soma, t) => soma + (t.duration || 0), 0));
    const arm = armazenamentoNaTela();
    const usadoSugerido = arm ? Math.round(arm.usado) : Math.round(minutosEquipe || 0);
    const limiteSugerido = arm ? Math.round(arm.limite) : LIMITE_FREE_MIN;
    const usadoDigitado = await pedirTexto(
      'Armazenamento atual',
      'Quantos minutos você tem usados hoje no armazenamento? Confira em Settings, Account. Sugestão pela tela e pela API: ' + usadoSugerido + ' minutos. Corrija se estiver diferente.'
    );
    const usado = parseInt(usadoDigitado, 10);
    if (!Number.isFinite(usado) || usado < 0) {
      await mostrarMensagem('Fireflies', 'Cancelado. Nada foi apagado.');
      return;
    }
    const limiteDigitado = await pedirTexto(
      'Limite do plano',
      'Qual é o limite total do seu plano em minutos? Sugestão: ' + limiteSugerido + ' minutos.'
    );
    const limite = parseInt(limiteDigitado, 10);
    if (!Number.isFinite(limite) || limite <= 0) {
      await mostrarMensagem('Fireflies', 'Cancelado. Nada foi apagado.');
      return;
    }
    LIMITE_FREE_MIN = limite;
    let acima = Math.max(0, usado - limite);
    const alvo = LIMITE_FREE_MIN + acima;
    const ordenadas = [...minhas].sort((a, b) => new Date(a.date) - new Date(b.date));
    const selecionadas = [];
    let somaSelecionadas = 0;
    for (const t of ordenadas) {
      if (somaSelecionadas >= alvo) break;
      selecionadas.push(t);
      somaSelecionadas += t.duration || 0;
    }
    console.table(selecionadas.map((t) => ({ titulo: t.title, data: t.date, minutos: Math.round(t.duration || 0) })));
    const minutos = Math.ceil((selecionadas.length * DELAY_MS) / 60000);
    const ok = await confirmarAcao('Apagar reuniões',
      'Plano Free: ' + LIMITE_FREE_MIN + ' minutos de armazenamento por equipe.\n' +
        (acima === null
          ? 'Não achei na tela quantos minutos estão acima do limite. Abra Settings, Account para o script ler esse número.\n'
          : 'Na tela: ' + acima + ' minutos acima do limite, ou seja, cerca de ' + usado + ' minutos usados.\n') +
        'API: minutes_consumed seu ' + Math.round(minutosConsumidos || 0) + ' e da equipe (' + equipe.length + ' membros) ' + minutosEquipe + '. Isso é consumo acumulado, não é o armazenamento atual da tela.\n' +
        'Suas reuniões: ' + minhas.length + ' reuniões, cerca de ' + meusMinutos + ' minutos (host ou organizador: ' + meuEmail + '), de ' + total + ' visíveis.\n\n' +
        'ATENÇÃO: para zerar o armazenamento, o alvo é apagar ' + alvo + ' minutos, que é o seu uso atual informado. Limite do plano: ' + LIMITE_FREE_MIN + ' minutos. Acima do limite: ' + acima + ' minutos.\n' +
        'Serão apagadas as ' + selecionadas.length + ' reuniões suas mais antigas, somando cerca de ' + Math.round(somaSelecionadas) + ' minutos. As outras ' + (minhas.length - selecionadas.length) + ' ficam e não serão tocadas. Isso é permanente e não tem volta.\n' +
        'Leva cerca de ' + minutos + ' min pelo limite da API. A lista completa está no console (F12).'
    );
    if (!ok) return;

    const certeza = await confirmarAcao('Tem certeza?', 'Última confirmação. Apagar agora as reuniões selecionadas? Não tem volta.');
    if (!certeza) {
      await mostrarMensagem('Fireflies', 'Cancelado. Nada foi apagado.');
      return;
    }

    const progresso = document.createElement('div');
    progresso.style.cssText = 'position:fixed;bottom:70px;right:20px;z-index:100000;background:#111;color:#fff;padding:12px 16px;border-radius:10px;font-family:sans-serif;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.35)';
    progresso.textContent = 'Apagando 0 de ' + selecionadas.length + '... não feche a aba.';
    document.body.appendChild(progresso);
    let apagadas = 0;
    const falhas = [];
    for (const t of selecionadas) {
      try {
        await gql(
          apiKey,
          'mutation($id: String!) { deleteTranscript(id: $id) { id title } }',
          { id: t.id }
        );
        apagadas++;
        console.log('[Fireflies] apagada', apagadas + '/' + selecionadas.length, t.title);
        progresso.textContent = 'Apagando ' + apagadas + ' de ' + selecionadas.length + '... não feche a aba.';
      } catch (e) {
        falhas.push(t.title + ': ' + e.message);
        console.warn('[Fireflies] falha', t.title, e.message);
        if (/too_many_requests/i.test(e.message)) {
          console.log('[Fireflies] limite atingido, esperando 65s');
          await new Promise((r) => setTimeout(r, 65000));
        }
      }
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }

    progresso.remove();
    let restantes = null;
    try {
      restantes = (await listarMinhas(apiKey)).minhas.length;
    } catch (e) {
      console.warn('[Fireflies] não consegui conferir o restante', e.message);
    }
    await mostrarMensagem('Fireflies', 
      'Pronto. Apagadas: ' + apagadas + ' de ' + selecionadas.length + ' selecionadas' +
        (restantes === null ? '' : '\nReuniões suas restantes: ' + restantes + (restantes === 0 ? ' (sua parte do armazenamento zerada)' : '')) +
        (falhas.length ? '\nFalhas: ' + falhas.length + ' (detalhes no console)' : '') +
        '\nRecarregue a página para conferir o armazenamento.'
    );
  }

  async function trocarApiKey() {
    const key = await pedirTexto('Nova API key do Fireflies', 'Cole a nova API key:', 'password');
    if (key) {
      GM_setValue('fireflies_api_key', key.trim());
      await mostrarMensagem('Fireflies', 'API key atualizada.');
    }
  }

  GM_registerMenuCommand('Apagar reuniões do meu armazenamento', apagarTodas);
  GM_registerMenuCommand('Trocar API key do Fireflies', trocarApiKey);

  const btn = document.createElement('button');
  btn.textContent = 'Apagar minhas reuniões';
  btn.style.cssText =
    'position:fixed;bottom:20px;right:20px;z-index:99999;padding:10px 16px;border-radius:8px;border:none;background:#c0392b;color:#fff;font-weight:600;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3)';
  btn.addEventListener('click', async () => {
    btn.textContent = 'Lendo suas reuniões...';
    btn.disabled = true;
    try {
      await apagarTodas();
    } catch (e) {
      console.error('[Fireflies] erro', e);
      await mostrarMensagem('Fireflies', 'Erro no script: ' + e.message + '\nDetalhes no console (F12).');
    } finally {
      btn.textContent = 'Apagar minhas reuniões';
      btn.disabled = false;
    }
  });
  document.body.appendChild(btn);
})();
