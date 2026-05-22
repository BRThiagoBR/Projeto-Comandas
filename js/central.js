// ============================================================
//  ESPETINHO v3 — Central
// ============================================================

const central = {
  abaAtiva:  'comandas',
  filtro:    '',
  lastSync:  null,
};

// ------------------------------------------------------------
//  BOOT
// ------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  if (!exigirLogin('central')) return;
  lerCardapio();
  renderCentral();
  bindCentral();
  iniciarPollingCentral();
});

function renderCentral() {
  renderAbasCentral();
  renderEstatisticas();
  if (central.abaAtiva === 'comandas')    renderComandasCentral();
  if (central.abaAtiva === 'cardapio')    renderCardapioCentral();
  if (central.abaAtiva === 'finalizadas') renderFinalizadasCentral();
  renderNotifBadgeCentral();
}

// ------------------------------------------------------------
//  ABAS
// ------------------------------------------------------------
function renderAbasCentral() {
  document.querySelectorAll('.tab-btn').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.aba === central.abaAtiva)
  );
  ['comandas', 'cardapio', 'finalizadas'].forEach(aba => {
    document.getElementById(`painel-${aba}`)?.classList.toggle('hidden', central.abaAtiva !== aba);
  });
}

// ------------------------------------------------------------
//  ESTATÍSTICAS
// ------------------------------------------------------------
function renderEstatisticas() {
  const todas      = lerComandas();
  const abertas    = todas.filter(c => c.status !== STATUS.FINALIZADA);
  const emPreparo  = todas.filter(c => c.status === STATUS.PREPARO);
  const prontas    = todas.filter(c => c.status === STATUS.PRONTO);
  const fat        = todas.reduce((s,c) => s + c.total, 0);

  document.getElementById('stat-abertas').textContent    = abertas.length;
  document.getElementById('stat-preparo').textContent    = emPreparo.length;
  document.getElementById('stat-prontas').textContent    = prontas.length;
  document.getElementById('stat-fat').textContent        = formatarMoeda(fat);
}

// ------------------------------------------------------------
//  COMANDAS ABERTAS
// ------------------------------------------------------------
function renderComandasCentral() {
  const todas    = lerComandas().filter(c => c.status !== STATUS.FINALIZADA);
  const filtro   = central.filtro.toLowerCase().trim();
  const visiveis = filtro ? todas.filter(c => c.cliente.toLowerCase().includes(filtro)) : todas;
  const grid     = document.getElementById('grid-comandas');

  if (!visiveis.length) {
    grid.innerHTML = `<div class="empty-state full-col">
      <div class="empty-icon">🍽️</div>
      <div class="empty-title">Nenhuma comanda aberta</div>
      <div class="empty-sub">Aguardando pedidos dos garçons</div>
    </div>`;
    return;
  }

  grid.innerHTML = [...visiveis].sort((a,b) => b.id - a.id).map(cardCentral).join('');

  grid.querySelectorAll('[data-st-acao]').forEach(btn => btn.addEventListener('click', () => {
    const id  = parseInt(btn.dataset.id);
    const acao = btn.dataset.stAcao;
    if (acao === 'pronto')     { marcarItensProntos(id); }
    else if (acao === 'preparo')    { atualizarStatusComanda(id, STATUS.PREPARO); }
    else if (acao === 'finalizar')  { atualizarStatusComanda(id, STATUS.FINALIZADA); }
    renderCentral();
    showToast(`Status atualizado!`, 'success');
  }));

  grid.querySelectorAll('[data-qty-central]').forEach(btn => btn.addEventListener('click', () => {
    const cid    = parseInt(btn.dataset.cid);
    const itemId = parseFloat(btn.dataset.itemId);
    const delta  = btn.dataset.qty === '+' ? 1 : -1;
    alterarQuantidadeItem(cid, itemId, delta);
    renderCentral();
  }));
}

function cardCentral(c) {
  const itensNovos   = c.itens.filter(i => i.itemStatus === ITEM_STATUS.NOVO);
  const itensProntos = c.itens.filter(i => i.itemStatus === ITEM_STATUS.PRONTO);

  const htmlNovos = itensNovos.length
    ? itensNovos.map(i => `
        <div class="item-linha">
          <span class="item-nome">${i.nome}</span>
          <div class="item-ctrl">
            <button class="qty-btn" data-qty-central data-qty="-" data-cid="${c.id}" data-item-id="${i.itemId}">−</button>
            <span class="item-qty">${i.quantidade}</span>
            <button class="qty-btn" data-qty-central data-qty="+" data-cid="${c.id}" data-item-id="${i.itemId}">+</button>
          </div>
          <span class="item-sub">${formatarMoeda(i.preco * i.quantidade)}</span>
        </div>`).join('')
    : `<div class="itens-vazio">Sem novos pedidos</div>`;

  const htmlProntos = itensProntos.length
    ? itensProntos.map(i => `
        <div class="item-linha item-pronto-row">
          <span class="item-nome">${i.nome}</span>
          <span class="item-qty-static">x${i.quantidade}</span>
          <span class="item-sub pronto-price">${formatarMoeda(i.preco * i.quantidade)}</span>
        </div>`).join('')
    : '';

  let botoesHTML = '';
  if (c.status === STATUS.ABERTA || c.status === STATUS.PREPARO) {
    botoesHTML = `
      <button class="btn btn-st preparo ${c.status===STATUS.PREPARO?'ativo':''}" data-st-acao="preparo" data-id="${c.id}">🔥 Em Preparo</button>
      <button class="btn btn-st pronto-btn" data-st-acao="pronto" data-id="${c.id}">✓ Pronto</button>
      <button class="btn btn-st finalizar-btn" data-st-acao="finalizar" data-id="${c.id}">⬛ Finalizar</button>`;
  } else if (c.status === STATUS.PRONTO) {
    botoesHTML = `
      <button class="btn btn-st preparo" data-st-acao="preparo" data-id="${c.id}">← Preparo</button>
      <button class="btn btn-st finalizar-btn" data-st-acao="finalizar" data-id="${c.id}">✓ Finalizar</button>`;
  }

  return `
    <div class="central-card borda-${c.status}">
      <div class="cc-head">
        <div class="cc-info">
          <span class="cc-num">#${String(c.numero).padStart(3,'0')} · ${formatarHora(c.criadaEm)}</span>
          <span class="cc-cliente">${c.cliente}</span>
        </div>
        <span class="spill spill-${c.status}">${STATUS_LABEL[c.status]}</span>
      </div>

      <!-- novos pedidos -->
      <div class="bloco-label novo-label">
        <span class="sl-dot novo"></span> Novos Pedidos
      </div>
      <div class="itens-bloco itens-novos">${htmlNovos}</div>

      <!-- prontos -->
      ${itensProntos.length ? `
      <div class="bloco-label pronto-label">
        <span class="sl-dot pronto"></span> Prontos
      </div>
      <div class="itens-bloco itens-prontos">${htmlProntos}</div>` : ''}

      <div class="central-total">
        <span class="ct-lbl">Total</span>
        <span class="ct-val">${formatarMoeda(c.total)}</span>
      </div>
      <div class="central-acoes">${botoesHTML}</div>
    </div>`;
}

// ------------------------------------------------------------
//  CARDÁPIO
// ------------------------------------------------------------
function renderCardapioCentral() {
  const lista = lerCardapio();
  document.getElementById('lista-cardapio').innerHTML = lista.map(p => `
    <div class="cardapio-linha">
      <span class="c-emoji">${p.emoji}</span>
      <div class="c-info">
        <span class="c-nome">${p.nome}</span>
        <span class="c-preco">${formatarMoeda(p.preco)}</span>
      </div>
      <div class="c-acoes">
        <button class="btn-icon editar" data-pid="${p.id}">✏️</button>
        <button class="btn-icon remover" data-pid="${p.id}">🗑</button>
      </div>
    </div>`).join('');

  document.querySelectorAll('.btn-icon.editar').forEach(btn => btn.addEventListener('click', () =>
    abrirEdicao(parseInt(btn.dataset.pid))
  ));
  document.querySelectorAll('.btn-icon.remover').forEach(btn => btn.addEventListener('click', () => {
    removerProduto(parseInt(btn.dataset.pid));
    renderCardapioCentral();
    showToast('Produto removido.', 'info');
  }));
}

function abrirEdicao(id) {
  const p = lerCardapio().find(x => x.id === id);
  if (!p) return;
  document.getElementById('edit-id').value    = p.id;
  document.getElementById('edit-emoji').value = p.emoji;
  document.getElementById('edit-nome').value  = p.nome;
  document.getElementById('edit-preco').value = p.preco;
  document.getElementById('form-edicao').classList.remove('hidden');
  document.getElementById('edit-nome').focus();
}

// ------------------------------------------------------------
//  FINALIZADAS
// ------------------------------------------------------------
function renderFinalizadasCentral() {
  const lista = [...lerComandas()].filter(c => c.status === STATUS.FINALIZADA).sort((a,b)=>b.id-a.id);
  const grid  = document.getElementById('lista-finalizadas');

  if (!lista.length) {
    grid.innerHTML = `<div class="empty-state full-col">
      <div class="empty-icon">✓</div>
      <div class="empty-title">Sem histórico</div>
      <div class="empty-sub">Comandas finalizadas aparecem aqui</div>
    </div>`;
    return;
  }

  grid.innerHTML = lista.map(c => `
    <div class="central-card borda-finalizada op-60">
      <div class="cc-head">
        <div class="cc-info">
          <span class="cc-num">#${String(c.numero).padStart(3,'0')} · ${formatarHora(c.criadaEm)}</span>
          <span class="cc-cliente">${c.cliente}</span>
        </div>
        <div style="text-align:right">
          <span class="spill spill-finalizada">Finalizada</span>
          <div class="cc-hora" style="margin-top:3px;">${formatarHora(c.atualizadaEm)}</div>
        </div>
      </div>
      <div class="itens-bloco">
        ${c.itens.map(i=>`
          <div class="item-linha">
            <span class="item-nome">${i.nome}</span>
            <span class="item-qty-static">x${i.quantidade}</span>
            <span class="item-sub">${formatarMoeda(i.preco*i.quantidade)}</span>
          </div>`).join('')}
      </div>
      <div class="central-total">
        <span class="ct-lbl">Total</span>
        <span class="ct-val">${formatarMoeda(c.total)}</span>
      </div>
    </div>`).join('');
}

// ------------------------------------------------------------
//  NOTIFICAÇÕES DA CENTRAL
// ------------------------------------------------------------
function renderNotifBadgeCentral() {
  const lista    = lerNotifs('central');
  const naoLidas = lista.filter(n => !n.lida).length;
  const badge    = document.getElementById('notif-badge');
  badge.textContent = naoLidas || '';
  badge.classList.toggle('hidden', !naoLidas);
}

function renderPainelNotifCentral() {
  const lista  = lerNotifs('central');
  const painel = document.getElementById('notif-lista');
  if (!lista.length) {
    painel.innerHTML = `<div class="notif-vazio">Sem notificações</div>`;
    return;
  }
  painel.innerHTML = lista.map(n => `
    <div class="notif-card notif-${n.tipo} ${n.lida?'lida':''}">
      <div class="notif-dot"></div>
      <div class="notif-body">
        <span class="notif-hora">${n.hora}</span>
        <span class="notif-msg">${n.msg}</span>
      </div>
    </div>`).join('');
}

// ------------------------------------------------------------
//  BIND
// ------------------------------------------------------------
function bindCentral() {
  // abas
  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
    central.abaAtiva = btn.dataset.aba;
    document.getElementById('form-edicao')?.classList.add('hidden');
    renderCentral();
  }));

  // busca
  document.getElementById('input-busca')?.addEventListener('input', e => {
    central.filtro = e.target.value;
    renderComandasCentral();
  });

  // notificações
  document.getElementById('btn-notif').addEventListener('click', () => {
    const p = document.getElementById('painel-notif');
    p.classList.toggle('hidden');
    if (!p.classList.contains('hidden')) { marcarNotifsLidas('central'); renderNotifBadgeCentral(); renderPainelNotifCentral(); }
  });
  document.getElementById('btn-limpar-notif').addEventListener('click', () => {
    limparNotifs('central'); renderPainelNotifCentral(); renderNotifBadgeCentral();
  });

  // cardápio — novo produto
  document.getElementById('btn-add-produto').addEventListener('click', () => {
    const nome  = document.getElementById('novo-nome').value.trim();
    const preco = parseFloat(document.getElementById('novo-preco').value);
    const emoji = document.getElementById('novo-emoji').value.trim() || '🍢';
    if (!nome || isNaN(preco) || preco <= 0) { showToast('Preencha nome e preço!', 'error'); return; }
    adicionarProduto(nome, preco, emoji);
    document.getElementById('novo-nome').value  = '';
    document.getElementById('novo-preco').value = '';
    document.getElementById('novo-emoji').value = '';
    renderCardapioCentral();
    showToast(`${nome} adicionado!`, 'success');
  });

  // salvar edição
  document.getElementById('btn-salvar-edicao').addEventListener('click', () => {
    const id    = parseInt(document.getElementById('edit-id').value);
    const nome  = document.getElementById('edit-nome').value.trim();
    const preco = parseFloat(document.getElementById('edit-preco').value);
    const emoji = document.getElementById('edit-emoji').value.trim();
    if (!nome || isNaN(preco) || preco <= 0) { showToast('Dados inválidos.', 'error'); return; }
    editarProduto(id, nome, preco, emoji);
    document.getElementById('form-edicao').classList.add('hidden');
    renderCardapioCentral();
    showToast('Produto atualizado!', 'success');
  });
  document.getElementById('btn-cancelar-edicao').addEventListener('click', () =>
    document.getElementById('form-edicao').classList.add('hidden')
  );

  // limpar finalizadas
  document.getElementById('btn-limpar-finalizadas').addEventListener('click', () => {
    limparFinalizadas(); renderCentral(); showToast('Histórico limpo.', 'info');
  });

  // logout
  document.getElementById('btn-logout').addEventListener('click', encerrarSessao);

  // fechar dropdown fora
  document.addEventListener('click', e => {
    const p = document.getElementById('painel-notif');
    if (!p.classList.contains('hidden') && !p.contains(e.target) && e.target.id !== 'btn-notif')
      p.classList.add('hidden');
  });
}

// ------------------------------------------------------------
//  POLLING
// ------------------------------------------------------------
function iniciarPollingCentral() {
  central.lastSync = localStorage.getItem(LS.SYNC);
  setInterval(() => {
    const atual = localStorage.getItem(LS.SYNC);
    if (atual !== central.lastSync) { central.lastSync = atual; renderCentral(); }
  }, 1500);
}
