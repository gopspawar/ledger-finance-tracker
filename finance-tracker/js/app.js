// ============================================================
// Ledger — app.js
// All dashboard logic: data, CRUD, charts, budgets, exports.
// ============================================================

let client;
let currentUser = null;
let categories = [];     // {id, name, type, color, icon}
let transactions = [];   // {id, category_id, type, amount, note, txn_date}
let budgets = [];        // {id, category_id, month, year, limit_amount}
let currentTxnType = "expense";
let overviewChartRef, categoryChartRef, trendChartRef;

const fmtINR = (n) =>
  "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---------------------------------------------------------------- bootstrap
document.addEventListener("DOMContentLoaded", async () => {
  client = getSupabaseClient();
  if (!client) return;

  const { data: { session } } = await client.auth.getSession();
  if (!session) { window.location.href = "index.html"; return; }
  currentUser = session.user;

  document.getElementById("userGreeting").textContent =
    "Signed in as " + (currentUser.user_metadata?.full_name || currentUser.email);

  document.getElementById("txnDate").valueAsDate = new Date();

  await Promise.all([loadCategories(), loadTransactions(), loadBudgets()]);
  populateCategorySelects();
  renderAll();
});

async function handleLogout() {
  await client.auth.signOut();
  window.location.href = "index.html";
}

// ---------------------------------------------------------------- data loading
async function loadCategories() {
  const { data, error } = await client
    .from("categories")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("name");
  if (error) return toast("Couldn't load categories: " + error.message, "expense");
  categories = data || [];
}

async function loadTransactions() {
  const { data, error } = await client
    .from("transactions")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("txn_date", { ascending: false });
  if (error) return toast("Couldn't load transactions: " + error.message, "expense");
  transactions = data || [];
}

async function loadBudgets() {
  const now = new Date();
  const { data, error } = await client
    .from("budgets")
    .select("*")
    .eq("user_id", currentUser.id)
    .eq("month", now.getMonth() + 1)
    .eq("year", now.getFullYear());
  if (error) return toast("Couldn't load budgets: " + error.message, "expense");
  budgets = data || [];
}

function categoryById(id) {
  return categories.find((c) => c.id === id);
}

// ---------------------------------------------------------------- nav
function showView(view) {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.getElementById("view-" + view).classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === view)
  );
  if (view === "reports") renderReportCharts();
  if (view === "transactions") renderTransactionsView();
  if (view === "budgets") renderBudgetsView();
  if (view === "categories") renderCategoriesView();
}

// ---------------------------------------------------------------- render orchestrator
function renderAll() {
  renderOverview();
  renderCategoriesView();
  renderBudgetsView();
  populateCategorySelects();
}

// ---------------------------------------------------------------- category selects / chips
function populateCategorySelects() {
  const fillSelect = (el, type) => {
    el.innerHTML = "";
    categories.filter((c) => c.type === type).forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `${c.icon || ""} ${c.name}`.trim();
      el.appendChild(opt);
    });
  };
  fillSelect(document.getElementById("txnCategory"), currentTxnType);
  fillSelect(document.getElementById("budgetCategory"), "expense");

  const fCat = document.getElementById("fCategory");
  const existing = fCat.value;
  fCat.innerHTML = '<option value="all">All categories</option>';
  categories.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = `${c.icon || ""} ${c.name}`.trim();
    fCat.appendChild(opt);
  });
  fCat.value = existing || "all";
}

function setTxnType(type) {
  currentTxnType = type;
  document.getElementById("typeExpenseBtn").classList.toggle("active", type === "expense");
  document.getElementById("typeIncomeBtn").classList.toggle("active", type === "income");
  populateCategorySelects();
}

function renderCategoriesView() {
  const incomeWrap = document.getElementById("incomeCategoryChips");
  const expenseWrap = document.getElementById("expenseCategoryChips");
  incomeWrap.innerHTML = "";
  expenseWrap.innerHTML = "";

  categories.forEach((c) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.style.borderColor = c.color;
    chip.innerHTML = `${c.icon || "🏷️"} ${c.name} <button title="Delete" onclick="deleteCategory('${c.id}')">✕</button>`;
    (c.type === "income" ? incomeWrap : expenseWrap).appendChild(chip);
  });

  if (!categories.some((c) => c.type === "income"))
    incomeWrap.innerHTML = '<span style="color:var(--text-lo)">No income categories yet.</span>';
  if (!categories.some((c) => c.type === "expense"))
    expenseWrap.innerHTML = '<span style="color:var(--text-lo)">No expense categories yet.</span>';
}

async function addCategory() {
  const name = document.getElementById("catName").value.trim();
  const type = document.getElementById("catType").value;
  const icon = document.getElementById("catIcon").value.trim() || "🏷️";
  const color = document.getElementById("catColor").value;

  if (!name) return toast("Give the category a name first.", "expense");

  const { data, error } = await client
    .from("categories")
    .insert({ user_id: currentUser.id, name, type, icon, color })
    .select()
    .single();

  if (error) return toast("Couldn't add category: " + error.message, "expense");

  categories.push(data);
  document.getElementById("catName").value = "";
  populateCategorySelects();
  renderCategoriesView();
  toast(`Category "${name}" added.`, "income");
}

async function deleteCategory(id) {
  if (!confirm("Delete this category? Transactions keep their history but lose the tag.")) return;
  const { error } = await client.from("categories").delete().eq("id", id);
  if (error) return toast("Couldn't delete category: " + error.message, "expense");
  categories = categories.filter((c) => c.id !== id);
  populateCategorySelects();
  renderCategoriesView();
  toast("Category deleted.", "expense");
}

// ---------------------------------------------------------------- transactions CRUD
async function addTransaction() {
  const amount = parseFloat(document.getElementById("txnAmount").value);
  const category_id = document.getElementById("txnCategory").value || null;
  const txn_date = document.getElementById("txnDate").value;
  const note = document.getElementById("txnNote").value.trim();

  if (!amount || amount <= 0) return toast("Enter an amount greater than zero.", "expense");
  if (!txn_date) return toast("Pick a date for this entry.", "expense");

  const { data, error } = await client
    .from("transactions")
    .insert({
      user_id: currentUser.id,
      category_id,
      type: currentTxnType,
      amount,
      note,
      txn_date
    })
    .select()
    .single();

  if (error) return toast("Couldn't save entry: " + error.message, "expense");

  transactions.unshift(data);
  document.getElementById("txnAmount").value = "";
  document.getElementById("txnNote").value = "";

  toast(
    (currentTxnType === "income" ? "+ " : "− ") + fmtINR(amount) + " stamped into the ledger.",
    currentTxnType
  );

  renderOverview();
  renderBudgetsView();
  checkBudgetAlerts();
}

async function deleteTransaction(id) {
  if (!confirm("Delete this entry?")) return;
  const { error } = await client.from("transactions").delete().eq("id", id);
  if (error) return toast("Couldn't delete: " + error.message, "expense");
  transactions = transactions.filter((t) => t.id !== id);
  renderOverview();
  renderTransactionsView();
  renderBudgetsView();
  toast("Entry deleted.", "expense");
}

// ---------------------------------------------------------------- overview
function thisMonthTxns() {
  const now = new Date();
  return transactions.filter((t) => {
    const d = new Date(t.txn_date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
}

function renderOverview() {
  const monthTxns = thisMonthTxns();
  const income = monthTxns.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0);
  const expense = monthTxns.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0);

  document.getElementById("statIncome").textContent = fmtINR(income);
  document.getElementById("statExpense").textContent = fmtINR(expense);
  document.getElementById("statBalance").textContent = fmtINR(income - expense);

  renderRecentTable();
  renderOverviewChart(income, expense);
}

function renderRecentTable() {
  const recent = transactions.slice(0, 8);
  document.getElementById("recentTable").innerHTML = buildLedgerTable(recent, false);
}

function renderOverviewChart(income, expense) {
  const ctx = document.getElementById("overviewChart");
  if (overviewChartRef) overviewChartRef.destroy();
  overviewChartRef = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Income", "Expense"],
      datasets: [{ data: [income, expense], backgroundColor: ["#2E9160", "#C0453A"], borderWidth: 0 }]
    },
    options: {
      plugins: { legend: { labels: { color: getComputedStyle(document.body).color } } },
      maintainAspectRatio: false
    }
  });
}

// ---------------------------------------------------------------- ledger table builder
function buildLedgerTable(rows, showBalance) {
  if (!rows.length) {
    return `<div class="empty-state"><span class="icon">📖</span>No entries yet — add your first transaction above.</div>`;
  }

  // running balance is computed oldest→newest, so sort ascending for the calc
  const sorted = [...rows].sort((a, b) => new Date(a.txn_date) - new Date(b.txn_date));
  let balance = 0;
  const balances = {};
  sorted.forEach((t) => {
    balance += t.type === "income" ? Number(t.amount) : -Number(t.amount);
    balances[t.id] = balance;
  });

  const bodyRows = rows.map((t) => {
    const cat = categoryById(t.category_id);
    return `
      <tr>
        <td>${new Date(t.txn_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</td>
        <td>${cat ? (cat.icon || "") + " " + escapeHtml(cat.name) : "—"}</td>
        <td>${escapeHtml(t.note || "")}</td>
        <td><span class="stamp ${t.type}">${t.type === "income" ? "Received" : "Paid"}</span></td>
        <td class="${t.type === "income" ? "amt-income" : "amt-expense"}">${t.type === "income" ? "+" : "−"}${fmtINR(t.amount)}</td>
        ${showBalance ? `<td class="running-balance">${fmtINR(balances[t.id])}</td>` : ""}
        <td class="row-actions"><button onclick="deleteTransaction('${t.id}')" title="Delete">🗑</button></td>
      </tr>`;
  }).join("");

  return `
    <table class="ledger">
      <thead><tr>
        <th>Date</th><th>Category</th><th>Note</th><th>Type</th><th>Amount</th>
        ${showBalance ? "<th>Balance</th>" : ""}
        <th></th>
      </tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ---------------------------------------------------------------- transactions view (filters)
function renderTransactionsView() {
  const search = document.getElementById("fSearch").value.toLowerCase();
  const type = document.getElementById("fType").value;
  const catId = document.getElementById("fCategory").value;
  const month = document.getElementById("fMonth").value; // yyyy-mm

  let rows = [...transactions];
  if (search) rows = rows.filter((t) => (t.note || "").toLowerCase().includes(search));
  if (type !== "all") rows = rows.filter((t) => t.type === type);
  if (catId !== "all") rows = rows.filter((t) => t.category_id === catId);
  if (month) rows = rows.filter((t) => t.txn_date.startsWith(month));

  document.getElementById("fullTable").innerHTML = buildLedgerTable(rows, true);
}

// ---------------------------------------------------------------- budgets
function renderBudgetsView() {
  populateCategorySelects();
  const monthTxns = thisMonthTxns();
  const wrap = document.getElementById("budgetList");

  if (!budgets.length) {
    wrap.innerHTML = '<div class="empty-state"><span class="icon">🎯</span>No budgets set for this month yet.</div>';
    return;
  }

  wrap.innerHTML = budgets.map((b) => {
    const cat = categoryById(b.category_id);
    const spent = monthTxns
      .filter((t) => t.type === "expense" && t.category_id === b.category_id)
      .reduce((s, t) => s + Number(t.amount), 0);
    const pct = Math.min(100, (spent / b.limit_amount) * 100 || 0);
    const state = spent > b.limit_amount ? "over" : pct > 80 ? "warn" : "ok";

    return `
      <div class="budget-item">
        <div class="b-head">
          <span>${cat ? (cat.icon || "") + " " + escapeHtml(cat.name) : "Uncategorized"}</span>
          <span>${fmtINR(spent)} / ${fmtINR(b.limit_amount)}</span>
        </div>
        <div class="b-track"><div class="b-fill ${state}" style="width:${pct}%"></div></div>
        ${state === "over" ? `<div class="b-alert">⚠ Over budget by ${fmtINR(spent - b.limit_amount)}</div>` : ""}
      </div>`;
  }).join("");
}

async function saveBudget() {
  const category_id = document.getElementById("budgetCategory").value;
  const limit_amount = parseFloat(document.getElementById("budgetLimit").value);
  if (!category_id || !limit_amount || limit_amount <= 0)
    return toast("Pick a category and a limit greater than zero.", "expense");

  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const { data, error } = await client
    .from("budgets")
    .upsert(
      { user_id: currentUser.id, category_id, month, year, limit_amount },
      { onConflict: "user_id,category_id,month,year" }
    )
    .select()
    .single();

  if (error) return toast("Couldn't save budget: " + error.message, "expense");

  budgets = budgets.filter((b) => b.category_id !== category_id);
  budgets.push(data);
  document.getElementById("budgetLimit").value = "";
  renderBudgetsView();
  toast("Budget saved.", "income");
}

function checkBudgetAlerts() {
  const monthTxns = thisMonthTxns();
  budgets.forEach((b) => {
    const spent = monthTxns
      .filter((t) => t.type === "expense" && t.category_id === b.category_id)
      .reduce((s, t) => s + Number(t.amount), 0);
    if (spent > b.limit_amount) {
      const cat = categoryById(b.category_id);
      toast(`⚠ ${cat ? cat.name : "A category"} just went over budget.`, "expense");
    }
  });
}

// ---------------------------------------------------------------- reports
function renderReportCharts() {
  // Spending by category (this month, expenses only)
  const monthTxns = thisMonthTxns().filter((t) => t.type === "expense");
  const byCat = {};
  monthTxns.forEach((t) => {
    const cat = categoryById(t.category_id);
    const label = cat ? cat.name : "Uncategorized";
    byCat[label] = (byCat[label] || 0) + Number(t.amount);
  });
  const catColors = monthTxns.map((t) => categoryById(t.category_id)?.color).filter(Boolean);

  const ctx1 = document.getElementById("categoryChart");
  if (categoryChartRef) categoryChartRef.destroy();
  categoryChartRef = new Chart(ctx1, {
    type: "pie",
    data: {
      labels: Object.keys(byCat),
      datasets: [{ data: Object.values(byCat), backgroundColor: palette(Object.keys(byCat).length) }]
    },
    options: { plugins: { legend: { labels: { color: getComputedStyle(document.body).color } } }, maintainAspectRatio: false }
  });

  // Last 6 months trend
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ label: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), y: d.getFullYear(), m: d.getMonth() });
  }
  const incomeSeries = months.map((mo) =>
    transactions.filter((t) => t.type === "income" && sameMonth(t.txn_date, mo)).reduce((s, t) => s + Number(t.amount), 0)
  );
  const expenseSeries = months.map((mo) =>
    transactions.filter((t) => t.type === "expense" && sameMonth(t.txn_date, mo)).reduce((s, t) => s + Number(t.amount), 0)
  );

  const ctx2 = document.getElementById("trendChart");
  if (trendChartRef) trendChartRef.destroy();
  trendChartRef = new Chart(ctx2, {
    type: "bar",
    data: {
      labels: months.map((m) => m.label),
      datasets: [
        { label: "Income", data: incomeSeries, backgroundColor: "#2E9160" },
        { label: "Expense", data: expenseSeries, backgroundColor: "#C0453A" }
      ]
    },
    options: {
      scales: {
        x: { ticks: { color: getComputedStyle(document.body).color } },
        y: { ticks: { color: getComputedStyle(document.body).color } }
      },
      plugins: { legend: { labels: { color: getComputedStyle(document.body).color } } },
      maintainAspectRatio: false
    }
  });
}

function sameMonth(dateStr, mo) {
  const d = new Date(dateStr);
  return d.getFullYear() === mo.y && d.getMonth() === mo.m;
}

function palette(n) {
  const base = ["#C9A15F", "#2E9160", "#C0453A", "#4A6FA5", "#8E5B9F", "#D98E48", "#5A8F7B", "#B0472F"];
  const out = [];
  for (let i = 0; i < n; i++) out.push(base[i % base.length]);
  return out;
}

// ---------------------------------------------------------------- exports
function exportCSV() {
  if (!transactions.length) return toast("Nothing to export yet.", "expense");
  const rows = transactions.map((t) => ({
    Date: t.txn_date,
    Type: t.type,
    Category: categoryById(t.category_id)?.name || "Uncategorized",
    Note: t.note || "",
    Amount: Number(t.amount)
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Transactions");
  XLSX.writeFile(wb, `ledger-export-${new Date().toISOString().slice(0, 10)}.xlsx`);
  toast("Excel file downloaded.", "income");
}

function exportPDF() {
  if (!transactions.length) return toast("Nothing to export yet.", "expense");
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("Ledger — Transaction Report", 14, 18);
  doc.setFontSize(10);
  doc.text(new Date().toLocaleDateString("en-IN"), 14, 25);

  const rows = transactions.map((t) => [
    new Date(t.txn_date).toLocaleDateString("en-IN"),
    t.type,
    categoryById(t.category_id)?.name || "Uncategorized",
    t.note || "",
    (t.type === "income" ? "+" : "-") + fmtINR(t.amount)
  ]);

  doc.autoTable({
    head: [["Date", "Type", "Category", "Note", "Amount"]],
    body: rows,
    startY: 30,
    styles: { fontSize: 9 }
  });

  doc.save(`ledger-export-${new Date().toISOString().slice(0, 10)}.pdf`);
  toast("PDF downloaded.", "income");
}

// ---------------------------------------------------------------- toasts
function toast(message, kind) {
  const stack = document.getElementById("toastStack");
  const el = document.createElement("div");
  el.className = "toast " + (kind === "income" ? "income-toast" : kind === "expense" ? "expense-toast" : "");
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}
