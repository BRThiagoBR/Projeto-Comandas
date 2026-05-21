// ============================================================
//  ESPETINHO — Core (compartilhado entre garçom e central)
//  Gerencia localStorage, modelo de dados e eventos internos
// ============================================================

// ------------------------------------------------------------
//  CHAVES DO localStorage
// ------------------------------------------------------------
const LS = {
  COMANDAS:  'esp_comandas',
  CARDAPIO:  'esp_cardapio',
  ALERTAS:   'esp_alertas',
  SYNC:      'esp_sync',        // timestamp de última alteração
};

// ------------------------------------------------------------
//  CARDÁPIO PADRÃO (usado na primeira execução)
// ------------------------------------------------------------
const CARDAPIO_PADRAO = [
  { id: 1, nome: 'Espeto de Carne',  emoji: '🥩', preco: 10.00, ativo: true },
  { id: 2, nome: 'Espeto de Frango', emoji: '🍗', preco: 9.00,  ativo: true },
  { id: 3, nome: 'Linguiça',         emoji: '🌭', preco: 11.00, ativo: true },
  { id: 4, nome: 'Refrigerante',     emoji: '🥤', preco: 6.00,  ativo: true },
  { id: 5, nome: 'Batata Frita',     emoji: '🍟', preco: 15.00, ativo: true },
];

// ------------------------------------------------------------
//  STATUS
// ------------------------------------------------------------
const STATUS = {
  ABERTA:     'aberta',
  PREPARO:    'em-preparo',
  PRONTO:     'pronto',
  FINALIZADA: 'finalizada',
};

const STATUS_LABEL = {
  [STATUS.ABERTA]:     'Aberta',
  [STATUS.PREPARO]:    'Em Preparo',
  [STATUS.PRONTO]:     'Pronto',
  [STATUS.FINALIZADA]: 'Finalizada',
};

// ------------------------------------------------------------
//  HELPERS DE LEITURA / ESCRITA
// ------------------------------------------------------------

function lerComandas() {
  try { return JSON.parse(localStorage.getItem(LS.COMANDAS)) || []; }
  catch { return []; }
}

function salvarComandas(arr) {
  localStorage.setItem(LS.COMANDAS, JSON.stringify(arr));
  dispararSync();
}

function lerCardapio() {
  try {
    const c = JSON.parse(localStorage.getItem(LS.CARDAPIO));
    if (c && c.length) return c;
  } catch {}
  // Inicializa com padrão se vazio
  salvarCardapio(CARDAPIO_PADRAO);
  return CARDAPIO_PADRAO;
}

function salvarCardapio(arr) {
  localStorage.setItem(LS.CARDAPIO, JSON.stringify(arr));
  dispararSync();
}

function lerAlertas() {
  try { return JSON.parse(localStorage.getItem(LS.ALERTAS)) || []; }
  catch { return []; }
}

function salvarAlertas(arr) {
  localStorage.setItem(LS.ALERTAS, JSON.stringify(arr));
}

// Dispara um evento de sincronização para outras abas
function dispararSync() {
  localStorage.setItem(LS.SYNC, Date.now().toString());
}

// ------------------------------------------------------------
//  OPERAÇÕES DE COMANDAS
// ------------------------------------------------------------

/** Cria uma nova comanda para o cliente e retorna ela */
function criarComanda(nomeCliente) {
  const comandas = lerComandas();
  const nova = {
    id:        Date.now(),
    numero:    gerarNumero(comandas),
    cliente:   nomeCliente.trim(),
    itens:     [],               // { produtoId, nome, preco, quantidade }
    status:    STATUS.ABERTA,
    total:     0,
    criadaEm:  new Date().toISOString(),
    atualizadaEm: new Date().toISOString(),
  };
  comandas.push(nova);
  salvarComandas(comandas);
  registrarAlerta(`Comanda de ${nova.cliente} criada.`, 'info');
  return nova;
}

/** Adiciona ou incrementa um item em uma comanda existente */
function adicionarItemComanda(comandaId, produto, quantidade = 1) {
  const comandas = lerComandas();
  const idx = comandas.findIndex(c => c.id === comandaId);
  if (idx === -1) return null;

  const comanda = comandas[idx];
  const itemIdx = comanda.itens.findIndex(i => i.produtoId === produto.id);

  if (itemIdx !== -1) {
    comanda.itens[itemIdx].quantidade += quantidade;
  } else {
    comanda.itens.push({
      produtoId:  produto.id,
      nome:       produto.nome,
      preco:      produto.preco,
      quantidade: quantidade,
    });
  }

  comanda.total = calcularTotal(comanda.itens);
  comanda.atualizadaEm = new Date().toISOString();
  salvarComandas(comandas);
  return comanda;
}

/** Altera a quantidade de um item (remove se chegar a 0) */
function alterarQuantidadeItem(comandaId, produtoId, delta) {
  const comandas = lerComandas();
  const idx = comandas.findIndex(c => c.id === comandaId);
  if (idx === -1) return;

  const comanda = comandas[idx];
  const itemIdx = comanda.itens.findIndex(i => i.produtoId === produtoId);
  if (itemIdx === -1) return;

  comanda.itens[itemIdx].quantidade += delta;
  if (comanda.itens[itemIdx].quantidade <= 0) {
    comanda.itens.splice(itemIdx, 1);
  }
  comanda.total = calcularTotal(comanda.itens);
  comanda.atualizadaEm = new Date().toISOString();
  salvarComandas(comandas);
}

/** Atualiza o status de uma comanda */
function atualizarStatusComanda(comandaId, novoStatus) {
  const comandas = lerComandas();
  const idx = comandas.findIndex(c => c.id === comandaId);
  if (idx === -1) return;

  const comanda = comandas[idx];
  const anterior = comanda.status;
  comanda.status = novoStatus;
  comanda.atualizadaEm = new Date().toISOString();
  salvarComandas(comandas);

  // Alerta automático por mudança de status
  const label = STATUS_LABEL[novoStatus] || novoStatus;
  if (novoStatus === STATUS.PRONTO) {
    registrarAlerta(`Pedido de ${comanda.cliente} está pronto! ✓`, 'success');
  } else if (novoStatus === STATUS.FINALIZADA) {
    registrarAlerta(`Comanda de ${comanda.cliente} foi finalizada.`, 'info');
  } else if (novoStatus === STATUS.PREPARO) {
    registrarAlerta(`Pedido de ${comanda.cliente} em preparo...`, 'warning');
  }
}

/** Remove uma comanda (só usada para limpar histórico) */
function excluirComanda(comandaId) {
  const comandas = lerComandas().filter(c => c.id !== comandaId);
  salvarComandas(comandas);
}

/** Limpa todas as comandas finalizadas */
function limparFinalizadas() {
  const ativas = lerComandas().filter(c => c.status !== STATUS.FINALIZADA);
  salvarComandas(ativas);
  registrarAlerta('Histórico de finalizadas limpo.', 'info');
}

// ------------------------------------------------------------
//  OPERAÇÕES DE CARDÁPIO
// ------------------------------------------------------------

function proximoIdCardapio() {
  const c = lerCardapio();
  return c.length ? Math.max(...c.map(p => p.id)) + 1 : 1;
}

function adicionarProduto(nome, preco, emoji) {
  const cardapio = lerCardapio();
  cardapio.push({
    id:    proximoIdCardapio(),
    nome:  nome.trim(),
    preco: parseFloat(preco),
    emoji: emoji || '🍢',
    ativo: true,
  });
  salvarCardapio(cardapio);
}

function editarProduto(id, nome, preco, emoji) {
  const cardapio = lerCardapio();
  const idx = cardapio.findIndex(p => p.id === id);
  if (idx === -1) return;
  cardapio[idx].nome  = nome.trim();
  cardapio[idx].preco = parseFloat(preco);
  cardapio[idx].emoji = emoji || cardapio[idx].emoji;
  salvarCardapio(cardapio);
}

function removerProduto(id) {
  const cardapio = lerCardapio().filter(p => p.id !== id);
  salvarCardapio(cardapio);
}

// ------------------------------------------------------------
//  ALERTAS
// ------------------------------------------------------------

function registrarAlerta(msg, tipo = 'info') {
  const alertas = lerAlertas();
  alertas.unshift({
    id:   Date.now(),
    msg,
    tipo, // info | success | warning | error
    lido: false,
    hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  });
  // Mantém no máximo 30 alertas
  salvarAlertas(alertas.slice(0, 30));
}

function marcarAlertasLidos() {
  const alertas = lerAlertas().map(a => ({ ...a, lido: true }));
  salvarAlertas(alertas);
}

function limparAlertas() {
  salvarAlertas([]);
}

// ------------------------------------------------------------
//  CÁLCULOS
// ------------------------------------------------------------

function calcularTotal(itens) {
  return itens.reduce((s, i) => s + i.preco * i.quantidade, 0);
}

function formatarMoeda(v) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarHora(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// ------------------------------------------------------------
//  NÚMERO SEQUENCIAL DA COMANDA
// ------------------------------------------------------------

function gerarNumero(comandas) {
  if (!comandas.length) return 1;
  return Math.max(...comandas.map(c => c.numero || 0)) + 1;
}

// ------------------------------------------------------------
//  TOAST VISUAL (inline na página)
// ------------------------------------------------------------

function showToast(msg, tipo = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const icons = { success: '✓', error: '✕', info: '●', warning: '!' };
  const el = document.createElement('div');
  el.className = `toast toast-${tipo}`;
  el.innerHTML = `<span class="toast-icon">${icons[tipo] || '●'}</span><span class="toast-msg">${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => el.classList.add('toast-hide'), 2800);
  setTimeout(() => el.remove(), 3200);
}
