// ==UserScript==
// @name         Fireflies - Apagar reuniões do meu armazenamento
// @namespace    luascfl
// @version      1.0.0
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

  function getApiKey() {
    let key = GM_getValue('fireflies_api_key', '');
    if (!key) {
      key = prompt(
        'Cole sua API key do Fireflies (Settings, Developer settings). Ela fica salva só no Tampermonkey, neste navegador.'
      );
      if (key) GM_setValue('fireflies_api_key', key.trim());
    }
    return key ? key.trim() : '';
  }

  async function listarMinhas(apiKey) {
    const me = await gql(apiKey, 'query { user { email name } }');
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
    return { meuEmail, total: todas.length, minhas };
  }

  async function apagarTodas() {
    const apiKey = getApiKey();
    if (!apiKey) return;

    let info;
    try {
      info = await listarMinhas(apiKey);
    } catch (e) {
      alert('Erro ao listar reuniões: ' + e.message);
      return;
    }

    const { meuEmail, total, minhas } = info;
    console.log('[Fireflies] conta', meuEmail, 'visíveis', total, 'minhas', minhas.length);
    console.table(minhas.map((t) => ({ titulo: t.title, data: t.date, host: t.host_email })));

    if (!minhas.length) {
      alert('Nenhuma reunião sua encontrada. Nada para apagar.');
      return;
    }

    const minutos = Math.ceil((minhas.length * DELAY_MS) / 60000);
    const ok = confirm(
      'Foram encontradas ' + minhas.length + ' reuniões suas (host ou organizador: ' + meuEmail + '), de ' + total + ' visíveis.\n\n' +
        'Apagar TODAS elas? Isso é permanente e libera o armazenamento.\n' +
        'Leva cerca de ' + minutos + ' min pelo limite da API. A lista completa está no console (F12).'
    );
    if (!ok) return;

    const digitado = prompt('Para confirmar, digite APAGAR');
    if (digitado !== 'APAGAR') {
      alert('Cancelado.');
      return;
    }

    let apagadas = 0;
    const falhas = [];
    for (const t of minhas) {
      try {
        await gql(
          apiKey,
          'mutation($id: String!) { deleteTranscript(id: $id) { id title } }',
          { id: t.id }
        );
        apagadas++;
        console.log('[Fireflies] apagada', apagadas + '/' + minhas.length, t.title);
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

    alert(
      'Pronto. Apagadas: ' + apagadas + ' de ' + minhas.length +
        (falhas.length ? '\nFalhas: ' + falhas.length + ' (detalhes no console)' : '') +
        '\nRecarregue a página para conferir o armazenamento.'
    );
  }

  function trocarApiKey() {
    const key = prompt('Nova API key do Fireflies:');
    if (key) {
      GM_setValue('fireflies_api_key', key.trim());
      alert('API key atualizada.');
    }
  }

  GM_registerMenuCommand('Apagar reuniões do meu armazenamento', apagarTodas);
  GM_registerMenuCommand('Trocar API key do Fireflies', trocarApiKey);

  const btn = document.createElement('button');
  btn.textContent = 'Apagar minhas reuniões';
  btn.style.cssText =
    'position:fixed;bottom:20px;right:20px;z-index:99999;padding:10px 16px;border-radius:8px;border:none;background:#c0392b;color:#fff;font-weight:600;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3)';
  btn.addEventListener('click', apagarTodas);
  document.body.appendChild(btn);
})();
