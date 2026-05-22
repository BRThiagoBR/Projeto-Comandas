// ============================================================
//  ESPETINHO v3 — Core
//  Dados, lógica de negócio e helpers compartilhados
// ============================================================

// ------------------------------------------------------------
//  CHAVES localStorage
// ------------------------------------------------------------
const LS = {
  COMANDAS:       'esp_comandas',
  CARDAPIO:       'esp_cardapio',
  NOTIF_GARCOM:   'esp_notif_garcom',   // notificações só do garçom
  NOTIF_CENTRAL:  'esp_notif_central',  // notificações só da central
  SYNC:           'esp_sync',
  SESSAO:         'esp_sessao',         // 'garcom' | 'central'
};

// ------------------------------------------------------------
//  SENHAS
// ------------------------------------------------------------
const SENHAS = { garcom: 'G2026', central: 'C2026' };

// ------------------------------------------------------------
//  CARDÁPIO PADRÃO
// ------------------------------------------------------------
const CARDAPIO_PADRAO = [
  { id: 1, nome: 'Espeto de Carne',  emoji: '🥩', preco: 10.00, ativo: true },
  { id: 2, nome: 'Espeto de Frango', emoji: '🍗', preco: 9.00,  ativo: true },
  { id: 3, nome: 'Linguiça',         emoji: '🌭', preco: 11.00, ativo: true },
  { id: 4, nome: 'Refrigerante',     emoji: '🥤', preco: 6.00,  ativo: true },
  { id: 5, nome: 'Batata Frita',     emoji: '🍟', preco: 15.00, ativo: true },
];

// ------------------------------------------------------------
//  STATUS DE COMANDA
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

// STATUS DE ITEM dentro de uma comanda
const ITEM_STATUS = {
  NOVO:   'novo',    // recém adicionado
  PRONTO: 'pronto',  // central marcou como pronto
};

// ============================================================
//  AUTENTICAÇÃO
// ============================================================

function getSessao() {
  return sessionStorage.getItem(LS.SESSAO);
}

function setSessao(perfil) {
  sessionStorage.setItem(LS.SESSAO, perfil);
}

function encerrarSessao() {
  sessionStorage.removeItem(LS.SESSAO);
  window.location.href = 'login.html';
}

/** Protege a página — redireciona se não estiver logado com o perfil correto */
function exigirLogin(perfilEsperado) {
  const sessao = getSessao();
  if (!sessao || sessao !== perfilEsperado) {
    window.location.href = 'login.html';
    return false;
  }
  return true;
}

// ============================================================
//  LEITURA / ESCRITA GENÉRICA
// ============================================================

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
  salvarCardapio(CARDAPIO_PADRAO);
  return CARDAPIO_PADRAO;
}

function salvarCardapio(arr) {
  localStorage.setItem(LS.CARDAPIO, JSON.stringify(arr));
  dispararSync();
}

function dispararSync() {
  localStorage.setItem(LS.SYNC, Date.now().toString());
}

// ============================================================
//  NOTIFICAÇÕES SEPARADAS POR PERFIL
// ============================================================

function lerNotifs(perfil) {
  const key = perfil === 'garcom' ? LS.NOTIF_GARCOM : LS.NOTIF_CENTRAL;
  try { return JSON.parse(localStorage.getItem(key)) || []; }
  catch { return []; }
}

function salvarNotifs(perfil, arr) {
  const key = perfil === 'garcom' ? LS.NOTIF_GARCOM : LS.NOTIF_CENTRAL;
  localStorage.setItem(key, JSON.stringify(arr.slice(0, 40)));
}

/**
 * Registra notificação para um ou mais perfis
 * @param {string} msg
 * @param {'info'|'success'|'warning'|'error'} tipo
 * @param {'garcom'|'central'|'ambos'} destino
 */
function registrarNotif(msg, tipo = 'info', destino = 'ambos') {
  const notif = {
    id:   Date.now() + Math.random(),
    msg,
    tipo,
    lida: false,
    hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  };

  const alvos = destino === 'ambos' ? ['garcom', 'central'] : [destino];
  alvos.forEach(perfil => {
    const lista = lerNotifs(perfil);
    lista.unshift(notif);
    salvarNotifs(perfil, lista);
  });
}

function marcarNotifsLidas(perfil) {
  const lista = lerNotifs(perfil).map(n => ({ ...n, lida: true }));
  salvarNotifs(perfil, lista);
}

function limparNotifs(perfil) {
  salvarNotifs(perfil, []);
}

// ============================================================
//  COMANDAS — CRUD
// ============================================================

function criarComanda(nomeCliente) {
  const comandas = lerComandas();
  const nova = {
    id:           Date.now(),
    numero:       gerarNumero(comandas),
    cliente:      nomeCliente.trim(),
    itens:        [],   // { produtoId, nome, preco, quantidade, status: ITEM_STATUS }
    status:       STATUS.ABERTA,
    total:        0,
    criadaEm:     new Date().toISOString(),
    atualizadaEm: new Date().toISOString(),
  };
  comandas.push(nova);
  salvarComandas(comandas);

  registrarNotif(`Nova comanda criada: ${nova.cliente}`, 'info', 'central');
  return nova;
}

function adicionarItemComanda(comandaId, produto, quantidade = 1) {
  const comandas = lerComandas();
  const idx = comandas.findIndex(c => c.id === comandaId);
  if (idx === -1) return null;

  const comanda  = comandas[idx];
  // Procura item com mesmo produto E mesmo status "novo" (novos podem ser agrupados)
  const itemIdx  = comanda.itens.findIndex(
    i => i.produtoId === produto.id && i.itemStatus === ITEM_STATUS.NOVO
  );

  if (itemIdx !== -1) {
    comanda.itens[itemIdx].quantidade += quantidade;
  } else {
    comanda.itens.push({
      itemId:     Date.now() + Math.random(),
      produtoId:  produto.id,
      nome:       produto.nome,
      preco:      produto.preco,
      quantidade,
      itemStatus: ITEM_STATUS.NOVO,
    });
  }

  comanda.total        = calcularTotal(comanda.itens);
  comanda.atualizadaEm = new Date().toISOString();
  salvarComandas(comandas);

  registrarNotif(`Novo pedido na comanda de ${comanda.cliente}: ${produto.nome}`, 'info', 'central');
  return comanda;
}

function alterarQuantidadeItem(comandaId, itemId, delta) {
  const comandas = lerComandas();
  const cIdx = comandas.findIndex(c => c.id === comandaId);
  if (cIdx === -1) return;

  const comanda = comandas[cIdx];
  const iIdx    = comanda.itens.findIndex(i => i.itemId === itemId);
  if (iIdx === -1) return;

  comanda.itens[iIdx].quantidade += delta;
  if (comanda.itens[iIdx].quantidade <= 0) comanda.itens.splice(iIdx, 1);

  comanda.total        = calcularTotal(comanda.itens);
  comanda.atualizadaEm = new Date().toISOString();
  salvarComandas(comandas);
}

/** Marca todos os itens "novos" de uma comanda como prontos */
function marcarItensProntos(comandaId) {
  const comandas = lerComandas();
  const idx = comandas.findIndex(c => c.id === comandaId);
  if (idx === -1) return;

  const comanda = comandas[idx];
  let algumMarcado = false;

  comanda.itens.forEach(item => {
    if (item.itemStatus === ITEM_STATUS.NOVO) {
      item.itemStatus = ITEM_STATUS.PRONTO;
      algumMarcado = true;
    }
  });

  comanda.status       = STATUS.PRONTO;
  comanda.atualizadaEm = new Date().toISOString();
  salvarComandas(comandas);

  if (algumMarcado) {
    registrarNotif(`Pedido de ${comanda.cliente} está pronto! ✓`, 'success', 'garcom');
    registrarNotif(`Pedido de ${comanda.cliente} marcado como pronto.`, 'success', 'central');
  }
}

/** Apenas atualiza o status da comanda (sem mexer nos itens) */
function atualizarStatusComanda(comandaId, novoStatus) {
  const comandas = lerComandas();
  const idx = comandas.findIndex(c => c.id === comandaId);
  if (idx === -1) return;

  const comanda    = comandas[idx];
  comanda.status   = novoStatus;
  comanda.atualizadaEm = new Date().toISOString();
  salvarComandas(comandas);

  if (novoStatus === STATUS.PREPARO) {
    registrarNotif(`Pedido de ${comanda.cliente} entrou em preparo...`, 'warning', 'garcom');
  } else if (novoStatus === STATUS.FINALIZADA) {
    registrarNotif(`Comanda de ${comanda.cliente} foi finalizada.`, 'info', 'garcom');
    registrarNotif(`Comanda de ${comanda.cliente} finalizada.`, 'info', 'central');
  }
}

function limparFinalizadas() {
  const ativas = lerComandas().filter(c => c.status !== STATUS.FINALIZADA);
  salvarComandas(ativas);
}

// ============================================================
//  CARDÁPIO
// ============================================================

function proximoIdCardapio() {
  const c = lerCardapio();
  return c.length ? Math.max(...c.map(p => p.id)) + 1 : 1;
}

function adicionarProduto(nome, preco, emoji) {
  const cardapio = lerCardapio();
  cardapio.push({ id: proximoIdCardapio(), nome: nome.trim(), preco: parseFloat(preco), emoji: emoji || '🍢', ativo: true });
  salvarCardapio(cardapio);
}

function editarProduto(id, nome, preco, emoji) {
  const cardapio = lerCardapio();
  const idx = cardapio.findIndex(p => p.id === id);
  if (idx === -1) return;
  cardapio[idx] = { ...cardapio[idx], nome: nome.trim(), preco: parseFloat(preco), emoji: emoji || cardapio[idx].emoji };
  salvarCardapio(cardapio);
}

function removerProduto(id) {
  salvarCardapio(lerCardapio().filter(p => p.id !== id));
}

// ============================================================
//  CÁLCULOS & FORMATAÇÃO
// ============================================================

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

function gerarNumero(comandas) {
  if (!comandas.length) return 1;
  return Math.max(...comandas.map(c => c.numero || 0)) + 1;
}

// ============================================================
//  TOAST
// ============================================================

function showToast(msg, tipo = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const icons = { success: '✓', error: '✕', info: 'i', warning: '!' };
  const el = document.createElement('div');
  el.className = `toast toast-${tipo}`;
  el.innerHTML = `<span class="toast-icon">${icons[tipo] || 'i'}</span><span class="toast-msg">${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => el.classList.add('toast-hide'), 2600);
  setTimeout(() => el.remove(), 3000);
}
