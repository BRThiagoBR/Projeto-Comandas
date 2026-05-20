// =========================================================
//  ESPETINHO — Sistema de Comandas
//  script.js — Lógica compartilhada entre Garçom e Central
// =========================================================

// ---------------------------------------------------------
//  CONSTANTES & DADOS DOS PRODUTOS
// ---------------------------------------------------------

/** Cardápio do espetinho */
const PRODUTOS = [
  { id: 1, nome: 'Espeto de Carne',   emoji: '🥩', preco: 10.00 },
  { id: 2, nome: 'Espeto de Frango',  emoji: '🍗', preco: 9.00  },
  { id: 3, nome: 'Linguiça',          emoji: '🌭', preco: 11.00 },
  { id: 4, nome: 'Refrigerante',      emoji: '🥤', preco: 6.00  },
  { id: 5, nome: 'Batata Frita',      emoji: '🍟', preco: 15.00 },
];

/** Chave usada no localStorage */
const LS_KEY = 'espetinho_comandas';

/** Status possíveis de uma comanda */
const STATUS = {
  PREPARO:    'em-preparo',
  PRONTO:     'pronto',
  FINALIZADO: 'finalizado',
};

// ---------------------------------------------------------
//  HELPERS DE ARMAZENAMENTO (localStorage)
// ---------------------------------------------------------

/** Retorna todas as comandas salvas */
function getComandasStorage() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/** Salva o array de comandas no localStorage */
function salvarComandas(comandas) {
  localStorage.setItem(LS_KEY, JSON.stringify(comandas));
}

/** Adiciona uma nova comanda ao storage e retorna ela */
function adicionarComanda(nomeCliente, itens) {
  const comandas = getComandasStorage();

  const novaComanda = {
    id:          Date.now(),                      // ID único por timestamp
    numero:      comandas.length + 1,             // Número sequencial
    cliente:     nomeCliente.trim(),
    itens:       itens,                           // [{ id, nome, preco, quantidade }]
    status:      STATUS.PREPARO,
    horario:     new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    total:       calcularTotal(itens),
  };

  comandas.push(novaComanda);
  salvarComandas(comandas);
  return novaComanda;
}

/** Atualiza o status de uma comanda pelo ID */
function atualizarStatus(id, novoStatus) {
  const comandas = getComandasStorage();
  const idx = comandas.findIndex(c => c.id === id);
  if (idx !== -1) {
    comandas[idx].status = novoStatus;
    salvarComandas(comandas);
    return true;
  }
  return false;
}

/** Remove uma comanda pelo ID */
function removerComanda(id) {
  const comandas = getComandasStorage().filter(c => c.id !== id);
  salvarComandas(comandas);
}

// ---------------------------------------------------------
//  HELPERS DE CÁLCULO
// ---------------------------------------------------------

/** Calcula o total de um array de itens */
function calcularTotal(itens) {
  return itens.reduce((soma, item) => soma + (item.preco * item.quantidade), 0);
}

/** Formata valor em BRL */
function formatarMoeda(valor) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// ---------------------------------------------------------
//  TOAST / NOTIFICAÇÕES
// ---------------------------------------------------------

/** Exibe um toast na tela
 * @param {string} msg     - Mensagem
 * @param {'success'|'error'|'info'} tipo
 */
function showToast(msg, tipo = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const icons = { success: '✅', error: '❌', info: '🔔' };
  const toast = document.createElement('div');
  toast.className = `toast ${tipo}`;
  toast.innerHTML = `<span>${icons[tipo]}</span><span>${msg}</span>`;
  container.appendChild(toast);

  // Remove o toast após a animação (2.75s)
  setTimeout(() => toast.remove(), 2900);
}

// ---------------------------------------------------------
//  DETECÇÃO DE PÁGINA
// ---------------------------------------------------------
const isGarcom  = document.body.dataset.page === 'garcom';
const isCentral = document.body.dataset.page === 'central';

// =========================================================
//  LÓGICA DA TELA DO GARÇOM
// =========================================================
if (isGarcom) {
  // Estado local do pedido em andamento
  let pedidoAtual = []; // [{ id, nome, emoji, preco, quantidade }]

  // --- Referências DOM ---
  const inputCliente = document.getElementById('input-cliente');
  const listaProdutos = document.getElementById('lista-produtos');
  const listaItens    = document.getElementById('lista-itens');
  const totalQtd      = document.getElementById('total-qtd');
  const totalValor    = document.getElementById('total-valor');
  const btnLimpar     = document.getElementById('btn-limpar');
  const btnEnviar     = document.getElementById('btn-enviar');

  // --- Renderizar cards de produtos ---
  function renderizarProdutos() {
    listaProdutos.innerHTML = '';

    PRODUTOS.forEach(produto => {
      const card = document.createElement('div');
      card.className = 'product-card';
      card.innerHTML = `
        <span class="product-emoji">${produto.emoji}</span>
        <div class="product-info">
          <div class="product-name">${produto.nome}</div>
          <div class="product-price">${formatarMoeda(produto.preco)}</div>
        </div>
        <button class="btn-add" data-id="${produto.id}">+ Adicionar</button>
      `;
      listaProdutos.appendChild(card);
    });

    // Evento de clique em "Adicionar"
    listaProdutos.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-add');
      if (!btn) return;
      const produtoId = parseInt(btn.dataset.id);
      adicionarItemAoPedido(produtoId);
    });
  }

  // --- Adicionar item ao pedido atual ---
  function adicionarItemAoPedido(produtoId) {
    const produto = PRODUTOS.find(p => p.id === produtoId);
    if (!produto) return;

    const existente = pedidoAtual.find(i => i.id === produtoId);
    if (existente) {
      existente.quantidade++;
    } else {
      pedidoAtual.push({ ...produto, quantidade: 1 });
    }

    renderizarItens();
    showToast(`${produto.nome} adicionado!`, 'success');
  }

  // --- Alterar quantidade de um item ---
  function alterarQuantidade(produtoId, delta) {
    const idx = pedidoAtual.findIndex(i => i.id === produtoId);
    if (idx === -1) return;

    pedidoAtual[idx].quantidade += delta;

    if (pedidoAtual[idx].quantidade <= 0) {
      pedidoAtual.splice(idx, 1); // Remove o item se quantidade chegar a 0
    }

    renderizarItens();
  }

  // --- Renderizar itens do pedido ---
  function renderizarItens() {
    if (pedidoAtual.length === 0) {
      listaItens.innerHTML = `
        <div class="order-empty">
          <span class="order-empty-icon">🍽️</span>
          <span class="order-empty-text">Nenhum item adicionado ainda</span>
        </div>
      `;
    } else {
      listaItens.innerHTML = pedidoAtual.map(item => `
        <div class="order-item" data-id="${item.id}">
          <span class="order-item-name">${item.emoji} ${item.nome}</span>
          <div class="order-item-controls">
            <button class="qty-btn btn-minus" data-id="${item.id}">−</button>
            <span class="qty-num">${item.quantidade}</span>
            <button class="qty-btn btn-plus" data-id="${item.id}">+</button>
          </div>
          <span class="item-subtotal">${formatarMoeda(item.preco * item.quantidade)}</span>
        </div>
      `).join('');

      // Eventos dos botões de quantidade
      listaItens.querySelectorAll('.btn-minus').forEach(btn => {
        btn.addEventListener('click', () => alterarQuantidade(parseInt(btn.dataset.id), -1));
      });
      listaItens.querySelectorAll('.btn-plus').forEach(btn => {
        btn.addEventListener('click', () => alterarQuantidade(parseInt(btn.dataset.id), +1));
      });
    }

    // Atualizar totais
    const qtd   = pedidoAtual.reduce((s, i) => s + i.quantidade, 0);
    const total  = calcularTotal(pedidoAtual);
    totalQtd.textContent  = qtd;
    totalValor.textContent = formatarMoeda(total);
  }

  // --- Limpar comanda ---
  btnLimpar.addEventListener('click', () => {
    if (pedidoAtual.length === 0) {
      showToast('A comanda já está vazia.', 'error');
      return;
    }
    pedidoAtual = [];
    renderizarItens();
    showToast('Comanda limpa!', 'info');
  });

  // --- Enviar pedido ---
  btnEnviar.addEventListener('click', () => {
    const nomeCliente = inputCliente.value.trim();

    if (!nomeCliente) {
      showToast('Informe o nome do cliente!', 'error');
      inputCliente.focus();
      return;
    }

    if (pedidoAtual.length === 0) {
      showToast('Adicione ao menos um item!', 'error');
      return;
    }

    // Salva no localStorage
    adicionarComanda(nomeCliente, pedidoAtual.map(i => ({
      id: i.id, nome: i.nome, preco: i.preco, quantidade: i.quantidade,
    })));

    showToast(`Pedido de ${nomeCliente} enviado! 🔥`, 'success');

    // Resetar formulário
    inputCliente.value = '';
    pedidoAtual = [];
    renderizarItens();
  });

  // --- Inicializar ---
  renderizarProdutos();
  renderizarItens();
}

// =========================================================
//  LÓGICA DA TELA DA CENTRAL
// =========================================================
if (isCentral) {
  // Filtro ativo
  let filtroAtivo = 'todos';

  // --- Referências DOM ---
  const grid            = document.getElementById('comandas-grid');
  const statTotal       = document.getElementById('stat-total');
  const statEmPreparo   = document.getElementById('stat-em-preparo');
  const statProntos     = document.getElementById('stat-prontos');
  const statFaturamento = document.getElementById('stat-faturamento');
  const filterTabs      = document.querySelectorAll('.filter-tab');

  // --- Aplicar filtro ---
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      filtroAtivo = tab.dataset.filter;
      renderizarCentral();
    });
  });

  // --- Renderizar tela da central ---
  function renderizarCentral() {
    const todasComandas = getComandasStorage();

    // Calcular estatísticas
    const abertas    = todasComandas.filter(c => c.status !== STATUS.FINALIZADO);
    const emPreparo  = todasComandas.filter(c => c.status === STATUS.PREPARO);
    const prontos    = todasComandas.filter(c => c.status === STATUS.PRONTO);
    const faturamento = todasComandas.reduce((s, c) => s + c.total, 0);

    statTotal.textContent       = todasComandas.length;
    statEmPreparo.textContent   = emPreparo.length;
    statProntos.textContent     = prontos.length;
    statFaturamento.textContent = formatarMoeda(faturamento);

    // Filtrar comandas para exibição
    let exibir = todasComandas;
    if (filtroAtivo === 'em-preparo')  exibir = emPreparo;
    if (filtroAtivo === 'pronto')      exibir = prontos;
    if (filtroAtivo === 'finalizado')  exibir = todasComandas.filter(c => c.status === STATUS.FINALIZADO);

    // Ordenar: mais recentes primeiro
    exibir = [...exibir].sort((a, b) => b.id - a.id);

    // Renderizar
    if (exibir.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <span class="empty-state-icon">🍡</span>
          <div class="empty-state-title">Nenhuma comanda aqui</div>
          <p class="empty-state-text">As comandas enviadas pelos garçons<br>aparecerão automaticamente.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = exibir.map(comanda => renderizarCardComanda(comanda)).join('');

    // Eventos dos botões de status
    grid.querySelectorAll('[data-acao]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id     = parseInt(btn.dataset.id);
        const acao   = btn.dataset.acao;
        tratarAcao(id, acao);
      });
    });
  }

  /** Gera o HTML de um card de comanda */
  function renderizarCardComanda(comanda) {
    const statusLabel = {
      [STATUS.PREPARO]:    'Em Preparo',
      [STATUS.PRONTO]:     'Pronto',
      [STATUS.FINALIZADO]: 'Finalizado',
    }[comanda.status] || comanda.status;

    const itensHTML = comanda.itens.map(item => `
      <div class="comanda-item-row">
        <span class="comanda-item-name">${item.nome}</span>
        <span class="comanda-item-qty">x${item.quantidade}</span>
        <span class="comanda-item-price">${formatarMoeda(item.preco * item.quantidade)}</span>
      </div>
    `).join('');

    // Botões baseados no status
    let botoesHTML = '';
    if (comanda.status === STATUS.PREPARO) {
      botoesHTML = `
        <button class="btn btn-sm btn-success" data-acao="pronto" data-id="${comanda.id}">✓ Pronto</button>
        <button class="btn btn-sm btn-danger"  data-acao="finalizar" data-id="${comanda.id}">Finalizar</button>
      `;
    } else if (comanda.status === STATUS.PRONTO) {
      botoesHTML = `
        <button class="btn btn-sm btn-info"   data-acao="preparo" data-id="${comanda.id}">↩ Preparo</button>
        <button class="btn btn-sm btn-danger" data-acao="finalizar" data-id="${comanda.id}">✓ Finalizar</button>
      `;
    } else {
      botoesHTML = `
        <button class="btn btn-sm btn-secondary" data-acao="excluir" data-id="${comanda.id}">🗑 Excluir</button>
      `;
    }

    return `
      <div class="comanda-card status-${comanda.status}" data-comanda-id="${comanda.id}">
        <div class="comanda-head">
          <div>
            <div class="comanda-number">#${String(comanda.numero).padStart(3, '0')} · ${comanda.horario}</div>
            <div class="comanda-client">${comanda.cliente}</div>
          </div>
          <span class="status-badge ${comanda.status}">${statusLabel}</span>
        </div>

        <div class="comanda-divider"></div>

        <div class="comanda-items">
          ${itensHTML}
        </div>

        <div class="comanda-total-row">
          <span class="comanda-total-label">Total</span>
          <span class="comanda-total-value">${formatarMoeda(comanda.total)}</span>
        </div>

        <div class="comanda-actions">
          ${botoesHTML}
        </div>
      </div>
    `;
  }

  /** Trata ações dos botões */
  function tratarAcao(id, acao) {
    if (acao === 'pronto') {
      atualizarStatus(id, STATUS.PRONTO);
      showToast('Pedido marcado como pronto! ✓', 'success');
    } else if (acao === 'preparo') {
      atualizarStatus(id, STATUS.PREPARO);
      showToast('Pedido voltou para preparo.', 'info');
    } else if (acao === 'finalizar') {
      atualizarStatus(id, STATUS.FINALIZADO);
      showToast('Comanda finalizada!', 'info');
    } else if (acao === 'excluir') {
      removerComanda(id);
      showToast('Comanda excluída.', 'info');
    }
    renderizarCentral();
  }

  // --- Polling: atualiza a cada 3 segundos para capturar novos pedidos ---
  function iniciarPolling() {
    let ultimaQuantidade = getComandasStorage().length;

    setInterval(() => {
      const atual = getComandasStorage().length;
      if (atual !== ultimaQuantidade) {
        ultimaQuantidade = atual;
        renderizarCentral();

        // Destaca visualmente o card mais novo
        if (atual > 0) {
          const primeiros = grid.querySelectorAll('.comanda-card');
          if (primeiros.length > 0) {
            primeiros[0].classList.add('new');
            setTimeout(() => primeiros[0].classList.remove('new'), 5000);
          }
          showToast('Novo pedido recebido! 🔥', 'info');
        }
      }
    }, 3000);
  }

  // --- Inicializar ---
  renderizarCentral();
  iniciarPolling();
}
