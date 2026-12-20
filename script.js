// ===== Storage Keys & State =====
const STORAGE_KEY = "rupeeflow_transactions_v1";
const THEME_KEY = "rupeeflow_theme";

let transactions = loadTransactions();
let usdRate = null;

// ===== DOM References =====
const form = document.getElementById("transaction-form");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const typeInput = document.getElementById("type");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("date");

const totalBalanceEl = document.getElementById("total-balance");
const convertedBalanceEl = document.getElementById("converted-balance");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");

const transactionListEl = document.getElementById("transaction-list");
const emptyStateEl = document.getElementById("empty-state");
const categoryChartEl = document.getElementById("category-chart");

const filterTypeEl = document.getElementById("filter-type");
const searchInputEl = document.getElementById("search-input");
const themeToggleBtn = document.getElementById("theme-toggle");
const exportCsvBtn = document.getElementById("export-csv");

// Default date input to today
dateInput.valueAsDate = new Date();

// ===== Utility Functions =====
function loadTransactions() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (err) {
    console.error("Failed to read from localStorage:", err);
    return [];
  }
}

const saveTransactions = () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
};

const formatINR = (num) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(num);

const clearErrors = () => {
  document.querySelectorAll(".error-msg").forEach((el) => (el.textContent = ""));
  [descriptionInput, amountInput, typeInput, categoryInput, dateInput].forEach(
    (input) => input.classList.remove("invalid")
  );
};

const showFieldError = (input, errorId, message) => {
  input.classList.add("invalid");
  document.getElementById(errorId).textContent = message;
};

// ===== Validation =====
const validateForm = ({ description, amount, type, category, date }) => {
  clearErrors();
  let isValid = true;

  if (!description.trim()) {
    showFieldError(descriptionInput, "error-description", "Please enter a description.");
    isValid = false;
  }

  if (Number.isNaN(amount) || amount <= 0) {
    showFieldError(amountInput, "error-amount", "Enter a positive amount greater than 0.");
    isValid = false;
  }

  if (!type) {
    showFieldError(typeInput, "error-type", "Select Income or Expense.");
    isValid = false;
  }

  if (!category) {
    showFieldError(categoryInput, "error-category", "Please choose a category.");
    isValid = false;
  }

  if (!date) {
    showFieldError(dateInput, "error-date", "Please select a valid date.");
    isValid = false;
  }

  return isValid;
};

// ===== Summary & Currency Conversion =====
const updateSummary = () => {
  const totals = transactions.reduce(
    (acc, { type, amount }) => {
      if (type === "income") acc.income += amount;
      else acc.expense += amount;
      return acc;
    },
    { income: 0, expense: 0 }
  );

  const balance = totals.income - totals.expense;

  totalIncomeEl.textContent = `+${formatINR(totals.income)}`;
  totalExpenseEl.textContent = `-${formatINR(totals.expense)}`;
  totalBalanceEl.textContent = formatINR(balance);

  if (usdRate) {
    const usdValue = (balance * usdRate).toFixed(2);
    convertedBalanceEl.textContent = `≈ $${usdValue} USD (live rate)`;
  }
};

const fetchUsdRate = async () => {
  try {
    const response = await fetch("https://api.frankfurter.app/latest?from=INR&to=USD");
    if (!response.ok) throw new Error("Network error fetching rate");
    const data = await response.json();
    usdRate = data.rates.USD;
    updateSummary();
  } catch (error) {
    convertedBalanceEl.textContent = "USD conversion unavailable offline";
    console.warn("Currency API error:", error);
  }
};

// ===== Category Chart Rendering =====
const renderCategoryChart = () => {
  const expenses = transactions.filter(({ type }) => type === "expense");

  if (expenses.length === 0) {
    categoryChartEl.innerHTML =
      `<p class="muted-text">Add expenses to see your category breakdown.</p>`;
    return;
  }

  const totalExpense = expenses.reduce((sum, { amount }) => sum + amount, 0);
  const byCategory = expenses.reduce((acc, { category, amount }) => {
    acc[category] = (acc[category] || 0) + amount;
    return acc;
  }, {});

  const sortedEntries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);

  categoryChartEl.innerHTML = sortedEntries
    .map(([category, amount]) => {
      const percent = Math.round((amount / totalExpense) * 100);
      return `
        <div class="chart-row">
          <div class="chart-label">
            <span><strong>${category}</strong></span>
            <span>${formatINR(amount)} (${percent}%)</span>
          </div>
          <div class="chart-track">
            <div class="chart-fill" style="width: ${percent}%;"></div>
          </div>
        </div>
      `;
    })
    .join("");
};

// ===== Render Transactions =====
const renderTransactions = () => {
  const filterType = filterTypeEl.value;
  const searchTerm = searchInputEl.value.trim().toLowerCase();

  const filtered = transactions.filter(({ type, description, category }) => {
    const matchesType = filterType === "all" || type === filterType;
    const matchesSearch =
      description.toLowerCase().includes(searchTerm) ||
      category.toLowerCase().includes(searchTerm);
    return matchesType && matchesSearch;
  });

  if (filtered.length === 0) {
    transactionListEl.innerHTML = "";
    emptyStateEl.style.display = "block";
    return;
  }

  emptyStateEl.style.display = "none";

  transactionListEl.innerHTML = filtered
    .map(({ id, description, amount, type, category, date }) => {
      const sign = type === "income" ? "+" : "-";
      const amountClass = type === "income" ? "income-text" : "expense-text";
      return `
        <li class="transaction-item ${type}">
          <div class="tx-info">
            <span class="tx-desc">${escapeHtml(description)}</span>
            <span class="tx-meta">${category} • ${date}</span>
          </div>
          <div class="tx-actions">
            <span class="tx-amount ${amountClass}">${sign}${formatINR(amount)}</span>
            <button
              type="button"
              class="btn-delete"
              data-id="${id}"
              aria-label="Delete ${escapeHtml(description)}"
            >
              Delete
            </button>
          </div>
        </li>
      `;
    })
    .join("");
};

const escapeHtml = (str) =>
  str.replace(/[&<>"']/g, (char) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[char])
  );

const renderApp = () => {
  updateSummary();
  renderCategoryChart();
  renderTransactions();
};

// ===== Event Handlers =====
form.addEventListener("submit", (e) => {
  e.preventDefault();

  const newTransaction = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    description: descriptionInput.value.trim(),
    amount: parseFloat(amountInput.value),
    type: typeInput.value,
    category: categoryInput.value,
    date: dateInput.value,
  };

  if (!validateForm(newTransaction)) return;

  transactions.unshift(newTransaction);
  saveTransactions();
  renderApp();

  form.reset();
  dateInput.valueAsDate = new Date();
  descriptionInput.focus();
});

// Event delegation for Delete button
transactionListEl.addEventListener("click", (e) => {
  const deleteBtn = e.target.closest(".btn-delete");
  if (!deleteBtn) return;

  const { id } = deleteBtn.dataset;
  transactions = transactions.filter((tx) => tx.id !== id);
  saveTransactions();
  renderApp();
});

filterTypeEl.addEventListener("change", renderTransactions);
searchInputEl.addEventListener("input", renderTransactions);

// ===== Dark / Light Theme =====
const applyTheme = (theme) => {
  document.documentElement.setAttribute("data-theme", theme);
  themeToggleBtn.textContent = theme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
  localStorage.setItem(THEME_KEY, theme);
};

themeToggleBtn.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
});

// ===== Export CSV =====
exportCsvBtn.addEventListener("click", () => {
  if (transactions.length === 0) {
    alert("No transactions to export yet!");
    return;
  }

  const headers = ["Date", "Description", "Category", "Type", "Amount (INR)"];
  const rows = transactions.map(({ date, description, category, type, amount }) => [
    date,
    `"${description.replace(/"/g, '""')}"`,
    category,
    type,
    amount.toFixed(2),
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `rupeeflow-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

// ===== Initialize =====
applyTheme(localStorage.getItem(THEME_KEY) || "light");
renderApp();
fetchUsdRate();
