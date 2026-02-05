// Modern Fake Crypto Wallet (client-side)
// Uses CoinGecko to fetch price + 24h change, stores balances in localStorage

const COINS = [
  { name: "Bitcoin", id: "bitcoin", symbol: "BTC", defaultBalance: 0.25 },
  { name: "Ethereum", id: "ethereum", symbol: "ETH", defaultBalance: 1 },
  { name: "Solana", id: "solana", symbol: "SOL", defaultBalance: 5 },
  { name: "Dogecoin", id: "dogecoin", symbol: "DOGE", defaultBalance: 1000 }
];

const REFRESH_MS = 60_000; // 60s

const state = {
  prices: {}, // id -> {usd, change_24h}
  balances: {}
};

const assetsGrid = document.getElementById("assets-grid");
const totalValueEl = document.getElementById("total-value");
const summaryNoteEl = document.getElementById("summary-note");
const refreshBtn = document.getElementById("refresh-btn");
const resetBtn = document.getElementById("reset-btn");
const recomputeBtn = document.getElementById("recompute-btn");
const searchInput = document.getElementById("search");

function loadBalances() {
  COINS.forEach(c => {
    const key = `fakewallet:b:${c.id}`;
    const raw = localStorage.getItem(key);
    state.balances[c.id] = raw !== null ? parseFloat(raw) || 0 : c.defaultBalance;
  });
}

function saveBalance(id, value) {
  state.balances[id] = value;
  localStorage.setItem(`fakewallet:b:${id}`, String(value));
}

function formatUSD(v) {
  if (!isFinite(v)) return "$0.00";
  return v.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

function createCard(coin) {
  const id = coin.id;
  const container = document.createElement("div");
  container.className = "card";
  container.dataset.coinId = id;

  // top row: coin info + price/change
  const topRow = document.createElement("div");
  topRow.className = "row";

  const coinInfo = document.createElement("div");
  coinInfo.className = "coin";
  const avatar = document.createElement("div");
  avatar.className = "coin-avatar";
  avatar.textContent = coin.symbol.slice(0,3).toUpperCase();
  const names = document.createElement("div");
  const nameEl = document.createElement("div");
  nameEl.className = "coin-name";
  nameEl.textContent = coin.name;
  const symbolEl = document.createElement("div");
  symbolEl.className = "coin-symbol";
  symbolEl.textContent = coin.symbol.toUpperCase();
  names.appendChild(nameEl);
  names.appendChild(symbolEl);
  coinInfo.appendChild(avatar);
  coinInfo.appendChild(names);

  const priceInfo = document.createElement("div");
  priceInfo.style.textAlign = "right";
  const priceEl = document.createElement("div");
  priceEl.className = "price";
  priceEl.textContent = "—";
  const changeEl = document.createElement("div");
  changeEl.className = "change";
  changeEl.textContent = "—";
  priceInfo.appendChild(priceEl);
  priceInfo.appendChild(changeEl);

  topRow.appendChild(coinInfo);
  topRow.appendChild(priceInfo);

  // middle row: balance input
  const midRow = document.createElement("div");
  midRow.className = "row balance-row";
  const balLabel = document.createElement("div");
  balLabel.textContent = "Balance";
  const balInput = document.createElement("input");
  balInput.className = "balance-input";
  balInput.type = "number";
  balInput.min = "0";
  balInput.step = "any";
  balInput.value = state.balances[id] ?? coin.defaultBalance;
  balInput.addEventListener("input", () => {
    const v = parseFloat(balInput.value) || 0;
    saveBalance(id, v);
    updateCardValue(id);
    computeTotal();
  });

  midRow.appendChild(balLabel);
  midRow.appendChild(balInput);

  // bottom row: value
  const bottomRow = document.createElement("div");
  bottomRow.className = "row";
  const valueLabel = document.createElement("div");
  valueLabel.textContent = "Value (USD)";
  const valueEl = document.createElement("div");
  valueEl.className = "value";
  valueEl.textContent = "$0.00";

  bottomRow.appendChild(valueLabel);
  bottomRow.appendChild(valueEl);

  container.appendChild(topRow);
  container.appendChild(midRow);
  container.appendChild(bottomRow);

  // store references
  container._priceEl = priceEl;
  container._changeEl = changeEl;
  container._balInput = balInput;
  container._valueEl = valueEl;

  return container;
}

function buildGrid(filter = "") {
  assetsGrid.innerHTML = "";
  const q = filter.trim().toLowerCase();
  COINS.forEach(c => {
    if (q && !(c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q))) return;
    const card = createCard(c);
    assetsGrid.appendChild(card);
  });
}

function updateCardPrice(id, priceUsd, change24h) {
  const card = assetsGrid.querySelector(`.card[data-coin-id="${id}"]`);
  if (!card) return;
  card._priceEl.textContent = formatUSD(priceUsd);
  const changeText = (typeof change24h === "number") ? `${change24h.toFixed(2)}%` : "—";
  card._changeEl.textContent = changeText;
  card._changeEl.classList.remove("up","down");
  if (typeof change24h === "number") {
    if (change24h >= 0) card._changeEl.classList.add("up");
    else card._changeEl.classList.add("down");
  }
}

function updateCardValue(id) {
  const card = assetsGrid.querySelector(`.card[data-coin-id="${id}"]`);
  if (!card) return;
  const price = state.prices[id] ? state.prices[id].usd : 0;
  const bal = parseFloat(state.balances[id]) || 0;
  const val = price * bal;
  card._valueEl.textContent = formatUSD(val);
}

function computeTotal() {
  let total = 0;
  COINS.forEach(c => {
    const price = state.prices[c.id] ? state.prices[c.id].usd : 0;
    const bal = parseFloat(state.balances[c.id]) || 0;
    total += price * bal;
  });
  totalValueEl.textContent = formatUSD(total);
}

async function fetchPrices() {
  try {
    summaryNoteEl.textContent = "Updating prices...";
    const ids = COINS.map(c => c.id).join(",");
    // include_24hr_change=true to get 24h change
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_24hr_change=true`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    COINS.forEach(c => {
      const p = data[c.id] && data[c.id].usd ? Number(data[c.id].usd) : 0;
      const change = data[c.id] && typeof data[c.id].usd_24h_change === "number" ? Number(data[c.id].usd_24h_change) : null;
      state.prices[c.id] = { usd: p, change_24h: change };
      updateCardPrice(c.id, p, change);
      updateCardValue(c.id);
    });

    computeTotal();
    summaryNoteEl.textContent = `Last updated: ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    console.error("fetchPrices error:", err);
    summaryNoteEl.textContent = "Error fetching prices (see console).";
  }
}

function resetBalances() {
  COINS.forEach(c => {
    saveBalance(c.id, c.defaultBalance);
  });
  // rebuild grid so inputs reflect default values
  buildGrid(searchInput.value);
  COINS.forEach(c => updateCardValue(c.id));
  computeTotal();
  summaryNoteEl.textContent = "Balances reset";
}

function startAutoRefresh() {
  setInterval(fetchPrices, REFRESH_MS);
}

function init() {
  loadBalances();
  buildGrid();
  fetchPrices();
  startAutoRefresh();

  refreshBtn.addEventListener("click", fetchPrices);
  resetBtn.addEventListener("click", () => {
    if (confirm("Reset balances to defaults?")) resetBalances();
  });
  recomputeBtn.addEventListener("click", computeTotal);
  searchInput.addEventListener("input", () => buildGrid(searchInput.value));
}

init();
