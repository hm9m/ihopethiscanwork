// Fake Crypto Wallet — client-side (no server)
// Uses CoinGecko public API to fetch prices
// Stores simulated balances in localStorage

const COINS = [
  { name: "Bitcoin", id: "bitcoin", symbol: "BTC", defaultBalance: 0.5 },
  { name: "Ethereum", id: "ethereum", symbol: "ETH", defaultBalance: 2 },
  { name: "Dogecoin", id: "dogecoin", symbol: "DOGE", defaultBalance: 1000 },
  { name: "Litecoin", id: "litecoin", symbol: "LTC", defaultBalance: 10 }
];

const REFRESH_MS = 60000; // 60s

const state = {
  prices: {}, // id -> usd price
  balances: {} // id -> number
};

const assetsBody = document.getElementById("assets-body");
const totalValueEl = document.getElementById("total-value");
const statusEl = document.getElementById("status");
const refreshBtn = document.getElementById("refresh-btn");
const resetBtn = document.getElementById("reset-btn");

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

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

function buildTable() {
  assetsBody.innerHTML = "";
  COINS.forEach(coin => {
    const tr = document.createElement("tr");
    tr.dataset.coinId = coin.id;

    const tdName = document.createElement("td");
    tdName.textContent = `${coin.name} (${coin.symbol})`;
    tr.appendChild(tdName);

    const tdBal = document.createElement("td");
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = "any";
    input.className = "balance-input";
    input.value = state.balances[coin.id] ?? coin.defaultBalance;
    input.addEventListener("input", () => {
      const v = parseFloat(input.value) || 0;
      saveBalance(coin.id, v);
      updateRowValue(coin.id);
      computeTotal();
    });
    tdBal.appendChild(input);
    tr.appendChild(tdBal);

    const tdPrice = document.createElement("td");
    tdPrice.className = "price-cell";
    tdPrice.textContent = "—";
    tr.appendChild(tdPrice);

    const tdValue = document.createElement("td");
    tdValue.className = "value-cell";
    tdValue.textContent = "$0.00";
    tr.appendChild(tdValue);

    assetsBody.appendChild(tr);
  });
}

function updateRowPrice(id, priceUsd) {
  const row = assetsBody.querySelector(`tr[data-coin-id="${id}"]`);
  if (!row) return;
  const priceCell = row.querySelector(".price-cell");
  priceCell.textContent = priceUsd ? formatUSD(priceUsd) : "—";
}

function updateRowValue(id) {
  const row = assetsBody.querySelector(`tr[data-coin-id="${id}"]`);
  if (!row) return;
  const valueCell = row.querySelector(".value-cell");
  const price = state.prices[id] || 0;
  const bal = parseFloat(state.balances[id]) || 0;
  const val = price * bal;
  valueCell.textContent = formatUSD(val);
}

function computeTotal() {
  let total = 0;
  COINS.forEach(c => {
    const price = state.prices[c.id] || 0;
    const bal = parseFloat(state.balances[c.id]) || 0;
    total += price * bal;
  });
  totalValueEl.textContent = formatUSD(total);
}

async function fetchPrices() {
  try {
    setStatus("Fetching prices...");
    const ids = COINS.map(c => c.id).join(",");
    // CoinGecko simple price endpoint
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    COINS.forEach(c => {
      const p = data[c.id] && data[c.id].usd ? Number(data[c.id].usd) : 0;
      state.prices[c.id] = p;
      updateRowPrice(c.id, p);
      updateRowValue(c.id);
    });
    computeTotal();
    setStatus(`Last updated: ${new Date().toLocaleTimeString()}`);
  } catch (err) {
    console.error("fetchPrices error:", err);
    setStatus("Error fetching prices (see console).", true);
  }
}

function resetBalances() {
  COINS.forEach(c => {
    saveBalance(c.id, c.defaultBalance);
  });
  buildTable();
  // update values with current prices
  COINS.forEach(c => updateRowValue(c.id));
  computeTotal();
  setStatus("Balances reset");
}

function startAutoRefresh() {
  setInterval(fetchPrices, REFRESH_MS);
}

function init() {
  loadBalances();
  buildTable();
  fetchPrices();
  startAutoRefresh();
  refreshBtn.addEventListener("click", fetchPrices);
  resetBtn.addEventListener("click", () => {
    if (confirm("Reset balances to defaults?")) resetBalances();
  });
}

init();
