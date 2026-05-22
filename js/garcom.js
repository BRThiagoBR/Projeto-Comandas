// ============================================================
//  ESPETINHO v3 — Garçom
// ============================================================

const garcom = {
  comandaAberta: null,
  filtro:        '',
  abaAtiva:      'abertas',
  lastSync:      null,
};

// ------------------------------------------------------------
//  BOOT
// ------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  if (!exigirLogin('garcom')) return;
  lerCardapio(); // seed
  renderTudo();
  bindEventos();
  iniciarPolling();
});

function renderTudo() {
  renderAbas();
  renderComandas();
  renderNotifBadge();
}

// ------------------------------------------------------------
//  ABAS
// ------------------------------------------------------------
function renderAbas() {
  const todas      = lerComandas();
  const abertas    = todas.filter(c => c.status !== STATUS.FINALIZADA);
  const finalizadas = todas.filter(c => c.status === STATUS.FINALIZADA);

  document.getElementById('tab-count-abertas').textContent    = abertas.length;
  document.getElementById('tab-count-finalizadas').textContent = finalizadas.length;

  document.getElementById('painel-abertas').classList.toggle('hidden', garcom.abaAtiva !== 'abertas');
  document.getElementById('painel-finalizadas').classList.toggle('hidden', garcom.abaAtiva !== 'finalizadas');

  document.querySelectorAll('.tab-btn').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.aba === garcom.abaAtiva)
  );
}

// ------------------------------------------------------------
//  LISTAS DE COMANDAS
// ------------------------------------------------------------
function renderComandas() {
  const todas       = lerComandas();
  const abertas     = todas.filter(c => c.status !== STATUS.FINALIZADA);
  const finalizadas = todas.filter(c => c.status === STATUS.FINALIZADA);
  const filtro      = garcom.filtro.toLowerCase().trim();
  const visiveis    = filtro ? abertas.filter(c => c.cliente.toLowerCase().includes(filtro)) : abertas;

  renderListaAbertas(visiveis);
  renderListaFinalizadas(finalizadas);
  renderFormPedido();
}

function renderListaAbertas(comandas) {
  const el = document.getElementById('lista-abertas');
  if (!comandas.length) {
    el.innerHTML = emptyState('🍡', 'Nenhuma comanda aberta', 'Crie uma nova comanda acima');
    return;
  }
  el.innerHTML = [...comandas].sort((a,b) => b.id - a.id).map(cardGarcom).join('');
  el.querySelectorAll('[data-acao="abrir"]').forEach(btn =>
    btn.addEventListener('click', () => abrirComanda(parseInt(btn.dataset.id)))
  );
}

function renderListaFinalizadas(comandas) {
  const el = document.getElementById('lista-finalizadas');
  if (!comandas.length) {
    el.innerHTML = emptyState('✓', 'Sem histórico', 'Comandas finalizadas aparecem aqui');
    return;
  }
  el.innerHTML = [...comandas].sort((a,b) => b.id - a.id).map(cardFinalizada).join('');
}

// ------------------------------------------------------------
//  CARDS
// ------------------------------------------------------------
function cardGarcom(c) {
  const ativa  = garcom.comandaAberta === c.id;
  const nItens = c.itens.reduce((s,i) => s + i.quantidade, 0);
  const nProntos = c.itens.filter(i => i.itemStatus === ITEM_STATUS.PRONTO).reduce((s,i)=>s+i.quantidade,0);

  return `
    <div class="comanda-card ${ativa ? 'comanda-ativa' : ''} borda-${c.status}">
      <div class="cc-head">
        <div class="cc-info">
          <span class="cc-num">#${String(c.numero).padStart(3,'0')}</span>
          <span class="cc-cliente">${c.cliente}</span>
          <span class="cc-hora">${formatarHora(c.criadaEm)}</span>
        </div>
        <div class="cc-meta">
          <span class="spill spill-${c.status}">${STATUS_LABEL[c.status]}</span>
          <span class="cc-total">${formatarMoeda(c.total)}</span>
        </div>
      </div>
      <div class="cc-foot">
        <div class="cc-counts">
          <span class="badge-count novo">${nItens - nProntos} novos</span>
          ${nProntos ? `<span class="badge-count pronto">${nProntos} prontos</span>` : ''}
        </div>
        <button class="btn btn-abrir" data-acao="abrir" data-id="${c.id}">
          ${ativa ? '✓ Aberta' : '→ Abrir'}
        </button>
      </div>
    </div>`;
}

function cardFinalizada(c) {
  const nItens = c.itens.reduce((s,i)=>s+i.quantidade,0);
  return `
    <div class="comanda-card borda-finalizada op-60">
      <div class="cc-head">
        <div class="cc-info">
          <span class="cc-num">#${String(c.numero).padStart(3,'0')}</span>
          <span class="cc-cliente">${c.cliente}</span>
        </div>
        <div class="cc-meta">
          <span class="spill spill-finalizada">Finalizada</span>
          <span class="cc-total">${formatarMoeda(c.total)}</span>
        </div>
      </div>
      <div class="cc-foot">
        <span class="cc-hora">${nItens} itens · ${formatarHora(c.criadaEm)}</span>
        <span class="cc-hora">Fechada ${formatarHora(c.atualizadaEm)}</span>
      </div>
    </div>`;
}

// ------------------------------------------------------------
//  ABRIR COMANDA / FORM DE PEDIDO
// ------------------------------------------------------------
function abrirComanda(id) {
  garcom.comandaAberta = garcom.comandaAberta === id ? null : id;
  renderComandas();
  if (garcom.comandaAberta) {
    setTimeout(() => document.getElementById('secao-pedido')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }
}

function renderFormPedido() {
  const secao = document.getElementById('secao-pedido');
  if (!garcom.comandaAberta) {
    secao.innerHTML = `
      <div class="pedido-placeholder">
        <span class="ph-icon">☝️</span>
        <p>Selecione uma comanda para adicionar itens</p>
      </div>`;
    return;
  }

  const comanda = lerComandas().find(c => c.id === garcom.comandaAberta);
  if (!comanda) { garcom.comandaAberta = null; renderComandas(); return; }

  const cardapio  = lerCardapio();
  const itensNovos   = comanda.itens.filter(i => i.itemStatus === ITEM_STATUS.NOVO);
  const itensProntos = comanda.itens.filter(i => i.itemStatus === ITEM_STATUS.PRONTO);
  const totalNovos   = itensNovos.reduce((s,i)=>s+i.quantidade,0);
  const totalProntos = itensProntos.reduce((s,i)=>s+i.quantidade,0);

  secao.innerHTML = `
    <!-- cabeçalho da comanda aberta -->
    <div class="pf-header">
      <div class="pf-header-info">
        <span class="pf-num">#${String(comanda.numero).padStart(3,'0')}</span>
        <span class="pf-cliente">${comanda.cliente}</span>
        <span class="spill spill-${comanda.status}">${STATUS_LABEL[comanda.status]}</span>
      </div>
      <button class="btn-fechar" id="btn-fechar-pedido">✕</button>
    </div>

    <!-- cardápio -->
    <div class="section-label mt-12">Cardápio</div>
    <div class="produtos-grid" id="produtos-grid">
      ${cardapio.map(p => `
        <div class="produto-card">
          <span class="p-emoji">${p.emoji}</span>
          <div class="p-info">
            <span class="p-nome">${p.nome}</span>
            <span class="p-preco">${formatarMoeda(p.preco)}</span>
          </div>
          <button class="btn-add-item" data-pid="${p.id}" title="Adicionar">+</button>
        </div>`).join('')}
    </div>

    <!-- novos pedidos -->
    <div class="section-label mt-16">
      <span class="sl-dot novo"></span> Novos Pedidos
      <span class="sl-count">${totalNovos}</span>
    </div>
    <div class="itens-bloco itens-novos" id="itens-novos">
      ${itensNovos.length
        ? itensNovos.map(i => itemLinhaGarcom(i)).join('')
        : `<div class="itens-vazio">Nenhum item pendente</div>`}
    </div>

    <!-- pedidos prontos -->
    ${itensProntos.length ? `
    <div class="section-label mt-12">
      <span class="sl-dot pronto"></span> Pedidos Prontos
      <span class="sl-count pronto">${totalProntos}</span>
    </div>
    <div class="itens-bloco itens-prontos" id="itens-prontos">
      ${itensProntos.map(i => itemLinhaPronto(i)).join('')}
    </div>` : ''}

    <!-- total -->
    <div class="pf-total">
      <div class="total-row">
        <span>Itens</span>
        <span>${comanda.itens.reduce((s,i)=>s+i.quantidade,0)}</span>
      </div>
      <div class="total-row grand">
        <span>Total</span>
        <span class="grand-valor">${formatarMoeda(comanda.total)}</span>
      </div>
    </div>

    <p class="pf-aviso">⚠️ Apenas a central pode finalizar comandas.</p>`;

  // eventos
  secao.querySelectorAll('.btn-add-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const prod = lerCardapio().find(p => p.id === parseInt(btn.dataset.pid));
      if (!prod) return;
      adicionarItemComanda(garcom.comandaAberta, prod);
      renderFormPedido(); renderComandas();
      showToast(`${prod.nome} adicionado!`, 'success');
    });
  });

  secao.querySelectorAll('[data-qty-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      const itemId = parseFloat(btn.dataset.itemId);
      const delta  = btn.dataset.qty === '+' ? 1 : -1;
      alterarQuantidadeItem(garcom.comandaAberta, itemId, delta);
      renderFormPedido(); renderComandas();
    });
  });

  document.getElementById('btn-fechar-pedido').addEventListener('click', () => {
    garcom.comandaAberta = null;
    renderComandas();
  });
}

function itemLinhaGarcom(item) {
  return `
    <div class="item-linha">
      <span class="item-nome">${item.nome}</span>
      <div class="item-ctrl">
        <button class="qty-btn" data-qty-item data-qty="-" data-item-id="${item.itemId}">−</button>
        <span class="item-qty">${item.quantidade}</span>
        <button class="qty-btn" data-qty-item data-qty="+" data-item-id="${item.itemId}">+</button>
      </div>
      <span class="item-sub">${formatarMoeda(item.preco * item.quantidade)}</span>
    </div>`;
}

function itemLinhaPronto(item) {
  return `
    <div class="item-linha item-pronto-row">
      <span class="item-nome">${item.nome}</span>
      <span class="item-qty-static">x${item.quantidade}</span>
      <span class="item-sub pronto-price">${formatarMoeda(item.preco * item.quantidade)}</span>
    </div>`;
}

// ------------------------------------------------------------
//  NOTIFICAÇÕES DO GARÇOM
// ------------------------------------------------------------
function renderNotifBadge() {
  const lista    = lerNotifs('garcom');
  const naoLidas = lista.filter(n => !n.lida).length;
  const badge    = document.getElementById('notif-badge');
  badge.textContent = naoLidas || '';
  badge.classList.toggle('hidden', !naoLidas);
}

function renderPainelNotif() {
  const lista  = lerNotifs('garcom');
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
function bindEventos() {
  // Criar comanda
  document.getElementById('btn-criar-comanda').addEventListener('click', () => {
    const inp  = document.getElementById('input-novo-cliente');
    const nome = inp.value.trim();
    if (!nome) { showToast('Informe o nome do cliente!', 'error'); inp.focus(); return; }
    const nova = criarComanda(nome);
    inp.value = '';
    garcom.abaAtiva = 'abertas';
    garcom.comandaAberta = nova.id;
    renderTudo();
    showToast(`Comanda de ${nome} criada!`, 'success');
    setTimeout(() => document.getElementById('secao-pedido')?.scrollIntoView({ behavior: 'smooth' }), 120);
  });

  document.getElementById('input-novo-cliente').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-criar-comanda').click();
  });

  // Busca
  document.getElementById('input-busca').addEventListener('input', e => {
    garcom.filtro = e.target.value;
    renderComandas();
  });

  // Abas
  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
    garcom.abaAtiva = btn.dataset.aba;
    renderAbas(); renderComandas();
  }));

  // Notificações
  document.getElementById('btn-notif').addEventListener('click', () => {
    const p = document.getElementById('painel-notif');
    p.classList.toggle('hidden');
    if (!p.classList.contains('hidden')) { marcarNotifsLidas('garcom'); renderNotifBadge(); renderPainelNotif(); }
  });
  document.getElementById('btn-limpar-notif').addEventListener('click', () => {
    limparNotifs('garcom'); renderPainelNotif(); renderNotifBadge();
  });

  // Limpar finalizadas
  document.getElementById('btn-limpar-finalizadas').addEventListener('click', () => {
    limparFinalizadas(); renderTudo(); showToast('Histórico limpo.', 'info');
  });

  // Logout
  document.getElementById('btn-logout').addEventListener('click', encerrarSessao);

  // Fechar dropdown clicando fora
  document.addEventListener('click', e => {
    const painel = document.getElementById('painel-notif');
    if (!painel.classList.contains('hidden') &&
        !painel.contains(e.target) &&
        e.target.id !== 'btn-notif') {
      painel.classList.add('hidden');
    }
  });
}

// ------------------------------------------------------------
//  POLLING
// ------------------------------------------------------------
function iniciarPolling() {
  garcom.lastSync = localStorage.getItem(LS.SYNC);
  setInterval(() => {
    const atual = localStorage.getItem(LS.SYNC);
    if (atual !== garcom.lastSync) { garcom.lastSync = atual; renderTudo(); }
  }, 1500);
}

// ------------------------------------------------------------
//  HELPERS
// ------------------------------------------------------------
function emptyState(icon, title, sub) {
  return `<div class="empty-state">
    <div class="empty-icon">${icon}</div>
    <div class="empty-title">${title}</div>
    <div class="empty-sub">${sub}</div>
  </div>`;
}
