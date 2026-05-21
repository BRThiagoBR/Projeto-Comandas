// ============================================================
//  ESPETINHO — Garçom (index.html)
//  Lógica completa da tela do garçom
// ============================================================

// Estado local desta tela
const garcom = {
  comandaAberta: null,    // ID da comanda selecionada
  filtro: '',             // texto de busca
  abaAtiva: 'abertas',   // 'abertas' | 'finalizadas'
  syncTimer: null,
  lastSync: null,
};

// ------------------------------------------------------------
//  INICIALIZAÇÃO
// ------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  garantirCardapio();
  renderTudo();
  bindEventos();
  iniciarPolling();
});

function garantirCardapio() {
  // Garante que o cardápio existe no localStorage
  lerCardapio();
}

function renderTudo() {
  renderAbas();
  renderComandas();
  renderAlertas();
}

// ------------------------------------------------------------
//  ABAS
// ------------------------------------------------------------

function renderAbas() {
  const abertas    = lerComandas().filter(c => c.status !== STATUS.FINALIZADA);
  const finalizadas = lerComandas().filter(c => c.status === STATUS.FINALIZADA);

  document.getElementById('tab-count-abertas').textContent = abertas.length;
  document.getElementById('tab-count-finalizadas').textContent = finalizadas.length;

  // Mostrar/ocultar painéis
  document.getElementById('painel-abertas').classList.toggle('hidden', garcom.abaAtiva !== 'abertas');
  document.getElementById('painel-finalizadas').classList.toggle('hidden', garcom.abaAtiva !== 'finalizadas');

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.aba === garcom.abaAtiva);
  });
}

// ------------------------------------------------------------
//  RENDERIZAR LISTA DE COMANDAS
// ------------------------------------------------------------

function renderComandas() {
  const todas = lerComandas();
  const abertas     = todas.filter(c => c.status !== STATUS.FINALIZADA);
  const finalizadas = todas.filter(c => c.status === STATUS.FINALIZADA);

  // Filtro de busca
  const filtro = garcom.filtro.toLowerCase().trim();
  const abertasFiltradas = filtro
    ? abertas.filter(c => c.cliente.toLowerCase().includes(filtro))
    : abertas;

  renderListaAbertas(abertasFiltradas);
  renderListaFinalizadas(finalizadas);
  renderFormPedido();
}

function renderListaAbertas(comandas) {
  const container = document.getElementById('lista-abertas');
  if (!comandas.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🍡</div>
        <div class="empty-title">Nenhuma comanda aberta</div>
        <div class="empty-sub">Crie uma nova comanda acima</div>
      </div>`;
    return;
  }

  container.innerHTML = comandas
    .sort((a, b) => b.id - a.id)
    .map(c => cardComandaGarcom(c))
    .join('');

  // Eventos dos cards
  container.querySelectorAll('[data-acao]').forEach(btn => {
    btn.addEventListener('click', e => {
      const acao = btn.dataset.acao;
      const id   = parseInt(btn.dataset.id);
      if (acao === 'abrir') abrirComanda(id);
    });
  });
}

function renderListaFinalizadas(comandas) {
  const container = document.getElementById('lista-finalizadas');
  if (!comandas.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✓</div>
        <div class="empty-title">Sem histórico</div>
        <div class="empty-sub">Comandas finalizadas aparecem aqui</div>
      </div>`;
    return;
  }

  container.innerHTML = comandas
    .sort((a, b) => b.id - a.id)
    .map(c => cardComandaFinalizada(c))
    .join('');
}

// Gera HTML do card de comanda aberta
function cardComandaGarcom(c) {
  const isAberta = garcom.comandaAberta === c.id;
  const statusCls = c.status.replace(' ', '-');
  const nItens = c.itens.reduce((s, i) => s + i.quantidade, 0);

  return `
    <div class="comanda-card ${isAberta ? 'comanda-ativa' : ''} status-borda-${c.status}" data-comanda-id="${c.id}">
      <div class="comanda-card-head">
        <div class="comanda-card-info">
          <span class="comanda-numero">#${String(c.numero).padStart(3,'0')}</span>
          <span class="comanda-cliente">${c.cliente}</span>
          <span class="comanda-hora">${formatarHora(c.criadaEm)}</span>
        </div>
        <div class="comanda-card-meta">
          <span class="status-pill status-${c.status}">${STATUS_LABEL[c.status]}</span>
          <span class="comanda-total-pill">${formatarMoeda(c.total)}</span>
        </div>
      </div>
      <div class="comanda-card-foot">
        <span class="comanda-itens-count">${nItens} ${nItens === 1 ? 'item' : 'itens'}</span>
        <button class="btn btn-abrir" data-acao="abrir" data-id="${c.id}">
          ${isAberta ? '✓ Aberta' : '→ Abrir comanda'}
        </button>
      </div>
    </div>`;
}

function cardComandaFinalizada(c) {
  const nItens = c.itens.reduce((s, i) => s + i.quantidade, 0);
  return `
    <div class="comanda-card comanda-finalizada-card">
      <div class="comanda-card-head">
        <div class="comanda-card-info">
          <span class="comanda-numero">#${String(c.numero).padStart(3,'0')}</span>
          <span class="comanda-cliente">${c.cliente}</span>
          <span class="comanda-hora">${formatarHora(c.criadaEm)}</span>
        </div>
        <div class="comanda-card-meta">
          <span class="status-pill status-finalizada">Finalizada</span>
          <span class="comanda-total-pill">${formatarMoeda(c.total)}</span>
        </div>
      </div>
      <div class="comanda-card-foot">
        <span class="comanda-itens-count">${nItens} ${nItens === 1 ? 'item' : 'itens'}</span>
        <span class="comanda-hora-sub">Finalizada às ${formatarHora(c.atualizadaEm)}</span>
      </div>
    </div>`;
}

// ------------------------------------------------------------
//  ABRIR COMANDA (formulário de pedido)
// ------------------------------------------------------------

function abrirComanda(id) {
  garcom.comandaAberta = (garcom.comandaAberta === id) ? null : id;
  renderComandas();

  if (garcom.comandaAberta) {
    // Scroll suave para o formulário
    setTimeout(() => {
      const el = document.getElementById('secao-pedido');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
}

function renderFormPedido() {
  const secao = document.getElementById('secao-pedido');
  if (!garcom.comandaAberta) {
    secao.innerHTML = `
      <div class="pedido-placeholder">
        <span>👆</span>
        <p>Abra uma comanda para adicionar itens</p>
      </div>`;
    return;
  }

  const comanda  = lerComandas().find(c => c.id === garcom.comandaAberta);
  if (!comanda) { garcom.comandaAberta = null; renderComandas(); return; }

  const cardapio = lerCardapio();

  secao.innerHTML = `
    <div class="pedido-header">
      <div class="pedido-header-info">
        <span class="pedido-numero">#${String(comanda.numero).padStart(3,'0')}</span>
        <span class="pedido-cliente-nome">${comanda.cliente}</span>
        <span class="status-pill status-${comanda.status}">${STATUS_LABEL[comanda.status]}</span>
      </div>
      <button class="btn btn-fechar-pedido" id="btn-fechar-pedido">✕</button>
    </div>

    <div class="section-label">Cardápio</div>
    <div class="produtos-grid" id="produtos-grid">
      ${cardapio.map(p => `
        <div class="produto-card">
          <span class="produto-emoji">${p.emoji}</span>
          <div class="produto-info">
            <span class="produto-nome">${p.nome}</span>
            <span class="produto-preco">${formatarMoeda(p.preco)}</span>
          </div>
          <button class="btn btn-add-item" data-produto-id="${p.id}">+</button>
        </div>`).join('')}
    </div>

    <div class="section-label">Itens da comanda</div>
    <div class="itens-comanda" id="itens-comanda">
      ${renderItensComanda(comanda)}
    </div>

    <div class="comanda-totais">
      <div class="total-linha">
        <span>Itens</span>
        <span>${comanda.itens.reduce((s,i) => s+i.quantidade, 0)}</span>
      </div>
      <div class="total-linha total-grande">
        <span>Total</span>
        <span class="total-valor">${formatarMoeda(comanda.total)}</span>
      </div>
    </div>`;

  // Eventos dos botões de produto
  secao.querySelectorAll('.btn-add-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = parseInt(btn.dataset.produtoId);
      const produto = lerCardapio().find(p => p.id === pid);
      if (!produto) return;
      adicionarItemComanda(garcom.comandaAberta, produto);
      renderFormPedido();
      renderComandas();
      showToast(`${produto.nome} adicionado!`, 'success');
    });
  });

  // Botões +/- dos itens
  secao.querySelectorAll('[data-qty-acao]').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid   = parseInt(btn.dataset.produtoId);
      const delta = btn.dataset.qtyAcao === '+' ? 1 : -1;
      alterarQuantidadeItem(garcom.comandaAberta, pid, delta);
      renderFormPedido();
      renderComandas();
    });
  });

  // Fechar
  document.getElementById('btn-fechar-pedido').addEventListener('click', () => {
    garcom.comandaAberta = null;
    renderComandas();
  });
}

function renderItensComanda(comanda) {
  if (!comanda.itens.length) {
    return `<div class="itens-vazio">Nenhum item ainda. Adicione pelo cardápio acima.</div>`;
  }
  return comanda.itens.map(item => `
    <div class="item-linha">
      <span class="item-nome">${item.nome}</span>
      <div class="item-controles">
        <button class="qty-btn" data-qty-acao="-" data-produto-id="${item.produtoId}">−</button>
        <span class="item-qty">${item.quantidade}</span>
        <button class="qty-btn" data-qty-acao="+" data-produto-id="${item.produtoId}">+</button>
      </div>
      <span class="item-subtotal">${formatarMoeda(item.preco * item.quantidade)}</span>
    </div>`).join('');
}

// ------------------------------------------------------------
//  ALERTAS (painel do garçom)
// ------------------------------------------------------------

function renderAlertas() {
  const lista  = lerAlertas();
  const badge  = document.getElementById('alertas-badge');
  const painel = document.getElementById('alertas-lista');
  if (!painel) return;

  const naoLidos = lista.filter(a => !a.lido).length;
  badge.textContent = naoLidos || '';
  badge.classList.toggle('hidden', !naoLidos);

  if (!lista.length) {
    painel.innerHTML = `<div class="alerta-vazio">Sem notificações</div>`;
    return;
  }

  painel.innerHTML = lista.map(a => `
    <div class="alerta-item alerta-${a.tipo} ${a.lido ? 'lido' : ''}">
      <span class="alerta-hora">${a.hora}</span>
      <span class="alerta-msg">${a.msg}</span>
    </div>`).join('');
}

// ------------------------------------------------------------
//  BIND DE EVENTOS GLOBAIS
// ------------------------------------------------------------

function bindEventos() {
  // Criar comanda
  document.getElementById('btn-criar-comanda').addEventListener('click', () => {
    const input = document.getElementById('input-novo-cliente');
    const nome  = input.value.trim();
    if (!nome) { showToast('Informe o nome do cliente!', 'error'); input.focus(); return; }

    const nova = criarComanda(nome);
    input.value = '';
    garcom.abaAtiva = 'abertas';
    garcom.comandaAberta = nova.id;
    renderTudo();
    showToast(`Comanda de ${nome} criada!`, 'success');

    setTimeout(() => {
      document.getElementById('secao-pedido')?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  });

  // Enter no input
  document.getElementById('input-novo-cliente').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-criar-comanda').click();
  });

  // Busca
  document.getElementById('input-busca').addEventListener('input', e => {
    garcom.filtro = e.target.value;
    renderComandas();
  });

  // Abas
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      garcom.abaAtiva = btn.dataset.aba;
      renderAbas();
      renderComandas();
    });
  });

  // Alertas — abrir/fechar painel
  document.getElementById('btn-alertas').addEventListener('click', () => {
    const painel = document.getElementById('painel-alertas');
    painel.classList.toggle('hidden');
    if (!painel.classList.contains('hidden')) {
      marcarAlertasLidos();
      renderAlertas();
    }
  });

  // Limpar alertas
  document.getElementById('btn-limpar-alertas').addEventListener('click', () => {
    limparAlertas();
    renderAlertas();
    showToast('Notificações limpas.', 'info');
  });

  // Limpar finalizadas
  document.getElementById('btn-limpar-finalizadas').addEventListener('click', () => {
    limparFinalizadas();
    renderTudo();
    showToast('Histórico limpo.', 'info');
  });
}

// ------------------------------------------------------------
//  POLLING — sincroniza com alterações da central
// ------------------------------------------------------------

function iniciarPolling() {
  garcom.lastSync = localStorage.getItem(LS.SYNC);

  setInterval(() => {
    const atual = localStorage.getItem(LS.SYNC);
    if (atual !== garcom.lastSync) {
      garcom.lastSync = atual;
      renderTudo();
    }
  }, 1500);
}
