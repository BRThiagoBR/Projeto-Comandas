// ============================================================
//  ESPETINHO — Central (central.html)
//  Lógica completa da tela da central
// ============================================================

const central = {
  abaAtiva:  'comandas',   // 'comandas' | 'cardapio' | 'finalizadas'
  filtro:    '',
  lastSync:  null,
  editandoId: null,        // ID do produto em edição no cardápio
};

// ------------------------------------------------------------
//  INICIALIZAÇÃO
// ------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  lerCardapio(); // garante cardapio padrão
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
  renderAlertasCentral();
}

// ------------------------------------------------------------
//  ABAS
// ------------------------------------------------------------

function renderAbasCentral() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.aba === central.abaAtiva);
  });
  ['comandas', 'cardapio', 'finalizadas'].forEach(aba => {
    const p = document.getElementById(`painel-${aba}`);
    if (p) p.classList.toggle('hidden', central.abaAtiva !== aba);
  });
}

// ------------------------------------------------------------
//  ESTATÍSTICAS
// ------------------------------------------------------------

function renderEstatisticas() {
  const todas = lerComandas();
  const abertas    = todas.filter(c => c.status !== STATUS.FINALIZADA);
  const emPreparo  = todas.filter(c => c.status === STATUS.PREPARO);
  const prontas    = todas.filter(c => c.status === STATUS.PRONTO);
  const faturamento = todas.reduce((s, c) => s + c.total, 0);

  document.getElementById('stat-abertas').textContent    = abertas.length;
  document.getElementById('stat-preparo').textContent    = emPreparo.length;
  document.getElementById('stat-prontas').textContent    = prontas.length;
  document.getElementById('stat-faturamento').textContent = formatarMoeda(faturamento);
}

// ------------------------------------------------------------
//  COMANDAS ABERTAS
// ------------------------------------------------------------

function renderComandasCentral() {
  const todas   = lerComandas().filter(c => c.status !== STATUS.FINALIZADA);
  const filtro  = central.filtro.toLowerCase().trim();
  const visíveis = filtro ? todas.filter(c => c.cliente.toLowerCase().includes(filtro)) : todas;
  const grid    = document.getElementById('grid-comandas');

  if (!visíveis.length) {
    grid.innerHTML = `
      <div class="empty-state full-col">
        <div class="empty-icon">🍽️</div>
        <div class="empty-title">Nenhuma comanda aberta</div>
        <div class="empty-sub">Aguardando pedidos dos garçons</div>
      </div>`;
    return;
  }

  grid.innerHTML = visíveis
    .sort((a, b) => b.id - a.id)
    .map(c => cardComandaCentral(c))
    .join('');

  // Eventos dos botões de status
  grid.querySelectorAll('[data-status-acao]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id     = parseInt(btn.dataset.id);
      const novoSt = btn.dataset.statusAcao;
      atualizarStatusComanda(id, novoSt);
      renderCentral();
      showToast(`Status atualizado: ${STATUS_LABEL[novoSt]}`, 'success');
    });
  });

  // Botões +/- de item na central
  grid.querySelectorAll('[data-qty-acao]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid   = parseInt(btn.dataset.comandaId);
      const pid   = parseInt(btn.dataset.produtoId);
      const delta = btn.dataset.qtyAcao === '+' ? 1 : -1;
      alterarQuantidadeItem(cid, pid, delta);
      renderCentral();
    });
  });
}

function cardComandaCentral(c) {
  const itensHTML = c.itens.length
    ? c.itens.map(i => `
        <div class="item-linha">
          <span class="item-nome">${i.nome}</span>
          <div class="item-controles">
            <button class="qty-btn" data-qty-acao="-" data-comanda-id="${c.id}" data-produto-id="${i.produtoId}">−</button>
            <span class="item-qty">${i.quantidade}</span>
            <button class="qty-btn" data-qty-acao="+" data-comanda-id="${c.id}" data-produto-id="${i.produtoId}">+</button>
          </div>
          <span class="item-subtotal">${formatarMoeda(i.preco * i.quantidade)}</span>
        </div>`).join('')
    : `<div class="itens-vazio">Sem itens</div>`;

  // Botões disponíveis por status
  let botoesHTML = '';
  if (c.status === STATUS.ABERTA || c.status === STATUS.PREPARO) {
    botoesHTML = `
      <button class="btn btn-status btn-preparo ${c.status===STATUS.PREPARO?'ativo':''}"
        data-status-acao="${STATUS.PREPARO}" data-id="${c.id}">🔥 Em Preparo</button>
      <button class="btn btn-status btn-pronto"
        data-status-acao="${STATUS.PRONTO}" data-id="${c.id}">✓ Pronto</button>
      <button class="btn btn-status btn-finalizar"
        data-status-acao="${STATUS.FINALIZADA}" data-id="${c.id}">⬛ Finalizar</button>`;
  } else if (c.status === STATUS.PRONTO) {
    botoesHTML = `
      <button class="btn btn-status btn-preparo"
        data-status-acao="${STATUS.PREPARO}" data-id="${c.id}">← Preparo</button>
      <button class="btn btn-status btn-finalizar"
        data-status-acao="${STATUS.FINALIZADA}" data-id="${c.id}">✓ Finalizar</button>`;
  }

  return `
    <div class="central-card status-borda-${c.status}">
      <div class="central-card-head">
        <div>
          <div class="comanda-numero">#${String(c.numero).padStart(3,'0')} · ${formatarHora(c.criadaEm)}</div>
          <div class="central-cliente">${c.cliente}</div>
        </div>
        <span class="status-pill status-${c.status}">${STATUS_LABEL[c.status]}</span>
      </div>
      <div class="central-itens">${itensHTML}</div>
      <div class="central-card-total">
        <span class="ct-label">Total</span>
        <span class="ct-valor">${formatarMoeda(c.total)}</span>
      </div>
      <div class="central-card-acoes">${botoesHTML}</div>
    </div>`;
}

// ------------------------------------------------------------
//  CARDÁPIO (gerenciamento)
// ------------------------------------------------------------

function renderCardapioCentral() {
  const cardapio = lerCardapio();
  const lista    = document.getElementById('lista-cardapio');

  lista.innerHTML = cardapio.map(p => `
    <div class="cardapio-linha" data-produto-id="${p.id}">
      <span class="cardapio-emoji">${p.emoji}</span>
      <div class="cardapio-info">
        <span class="cardapio-nome">${p.nome}</span>
        <span class="cardapio-preco">${formatarMoeda(p.preco)}</span>
      </div>
      <div class="cardapio-acoes">
        <button class="btn btn-editar-produto" data-produto-id="${p.id}">✏️</button>
        <button class="btn btn-remover-produto" data-produto-id="${p.id}">🗑</button>
      </div>
    </div>`).join('');

  // Editar
  lista.querySelectorAll('.btn-editar-produto').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = parseInt(btn.dataset.produtoId);
      abrirModalEdicao(id);
    });
  });

  // Remover
  lista.querySelectorAll('.btn-remover-produto').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = parseInt(btn.dataset.produtoId);
      removerProduto(id);
      renderCardapioCentral();
      showToast('Produto removido.', 'info');
    });
  });
}

// Abre formulário inline de edição
function abrirModalEdicao(id) {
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
  const finalizadas = lerComandas()
    .filter(c => c.status === STATUS.FINALIZADA)
    .sort((a, b) => b.id - a.id);

  const lista = document.getElementById('lista-finalizadas');

  if (!finalizadas.length) {
    lista.innerHTML = `
      <div class="empty-state full-col">
        <div class="empty-icon">✓</div>
        <div class="empty-title">Sem histórico</div>
        <div class="empty-sub">Comandas finalizadas aparecerão aqui</div>
      </div>`;
    return;
  }

  lista.innerHTML = finalizadas.map(c => `
    <div class="central-card central-card-fin">
      <div class="central-card-head">
        <div>
          <div class="comanda-numero">#${String(c.numero).padStart(3,'0')} · ${formatarHora(c.criadaEm)}</div>
          <div class="central-cliente">${c.cliente}</div>
        </div>
        <div style="text-align:right">
          <span class="status-pill status-finalizada">Finalizada</span>
          <div class="comanda-hora" style="margin-top:4px;">${formatarHora(c.atualizadaEm)}</div>
        </div>
      </div>
      <div class="central-itens">
        ${c.itens.map(i => `
          <div class="item-linha">
            <span class="item-nome">${i.nome}</span>
            <span class="item-qty-static">x${i.quantidade}</span>
            <span class="item-subtotal">${formatarMoeda(i.preco * i.quantidade)}</span>
          </div>`).join('')}
      </div>
      <div class="central-card-total">
        <span class="ct-label">Total</span>
        <span class="ct-valor">${formatarMoeda(c.total)}</span>
      </div>
    </div>`).join('');
}

// ------------------------------------------------------------
//  ALERTAS NA CENTRAL
// ------------------------------------------------------------

function renderAlertasCentral() {
  const lista    = lerAlertas();
  const badge    = document.getElementById('alertas-badge');
  const painel   = document.getElementById('alertas-lista');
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
//  BIND DE EVENTOS
// ------------------------------------------------------------

function bindCentral() {
  // Abas
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      central.abaAtiva = btn.dataset.aba;
      central.editandoId = null;
      document.getElementById('form-edicao')?.classList.add('hidden');
      renderCentral();
    });
  });

  // Busca na central
  document.getElementById('input-busca')?.addEventListener('input', e => {
    central.filtro = e.target.value;
    renderComandasCentral();
  });

  // Alertas
  document.getElementById('btn-alertas').addEventListener('click', () => {
    const painel = document.getElementById('painel-alertas');
    painel.classList.toggle('hidden');
    if (!painel.classList.contains('hidden')) {
      marcarAlertasLidos();
      renderAlertasCentral();
    }
  });
  document.getElementById('btn-limpar-alertas').addEventListener('click', () => {
    limparAlertas();
    renderAlertasCentral();
  });

  // Adicionar produto
  document.getElementById('btn-add-produto').addEventListener('click', () => {
    const nome  = document.getElementById('novo-nome').value.trim();
    const preco = parseFloat(document.getElementById('novo-preco').value);
    const emoji = document.getElementById('novo-emoji').value.trim() || '🍢';
    if (!nome || isNaN(preco) || preco <= 0) {
      showToast('Preencha nome e preço válidos.', 'error'); return;
    }
    adicionarProduto(nome, preco, emoji);
    document.getElementById('novo-nome').value  = '';
    document.getElementById('novo-preco').value = '';
    document.getElementById('novo-emoji').value = '';
    renderCardapioCentral();
    showToast(`${nome} adicionado ao cardápio!`, 'success');
  });

  // Salvar edição de produto
  document.getElementById('btn-salvar-edicao').addEventListener('click', () => {
    const id    = parseInt(document.getElementById('edit-id').value);
    const nome  = document.getElementById('edit-nome').value.trim();
    const preco = parseFloat(document.getElementById('edit-preco').value);
    const emoji = document.getElementById('edit-emoji').value.trim();
    if (!nome || isNaN(preco) || preco <= 0) {
      showToast('Dados inválidos.', 'error'); return;
    }
    editarProduto(id, nome, preco, emoji);
    document.getElementById('form-edicao').classList.add('hidden');
    renderCardapioCentral();
    showToast('Produto atualizado!', 'success');
  });

  // Cancelar edição
  document.getElementById('btn-cancelar-edicao').addEventListener('click', () => {
    document.getElementById('form-edicao').classList.add('hidden');
  });

  // Limpar finalizadas
  document.getElementById('btn-limpar-finalizadas').addEventListener('click', () => {
    limparFinalizadas();
    renderCentral();
    showToast('Histórico limpo.', 'info');
  });
}

// ------------------------------------------------------------
//  POLLING
// ------------------------------------------------------------

function iniciarPollingCentral() {
  central.lastSync = localStorage.getItem(LS.SYNC);
  setInterval(() => {
    const atual = localStorage.getItem(LS.SYNC);
    if (atual !== central.lastSync) {
      central.lastSync = atual;
      renderCentral();
    }
  }, 1500);
}
