import { useEffect, useState } from "react";
import {
  CATEGORY_COLORS,
  CATEGORY_OPTIONS,
  initialTransactions,
} from "./data/transactions.data";
import { demoUsers } from "./data/users.data";
import {
  capitalize,
  formatCurrency,
  formatDate,
  getExpenseCategoryTotals,
  getFilteredTransactions,
  getMonthSnapshot,
  getMonthlySeries,
  getTotals,
  monthName,
} from "./lib/dashboard";

const STORAGE_KEY = "northstar-finance-dashboard-transactions-v2";
const SESSION_KEY = "northstar-finance-dashboard-session-v2";
const THEME_KEY = "northstar-finance-dashboard-theme-v2";

const emptyForm = {
  date: "",
  description: "",
  category: CATEGORY_OPTIONS[0],
  type: "expense",
  amount: "",
  notes: "",
};

export default function App() {
  const [theme, setTheme] = useState(() => loadTheme());
  const [transactions, setTransactions] = useState(() => loadTransactions());
  const [session, setSession] = useState(() => loadSession());
  const [filters, setFilters] = useState({
    search: "",
    type: "all",
    category: "all",
  });
  const [sort, setSort] = useState({
    field: "date",
    direction: "desc",
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    document.body.dataset.theme = theme;
    persistValue(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    persistValue(STORAGE_KEY, transactions);
  }, [transactions]);

  useEffect(() => {
    persistValue(SESSION_KEY, session);
  }, [session]);

  const user = session;
  const isAdmin = user?.role === "admin";
  const filteredTransactions = getFilteredTransactions(transactions, filters, sort);
  const totals = getTotals(transactions);
  const trendSeries = getMonthlySeries(transactions, 6);
  const expenseCategories = getExpenseCategoryTotals(transactions);
  const thisMonth = getMonthSnapshot(transactions, 0);
  const lastMonth = getMonthSnapshot(transactions, 1);
  const delta = thisMonth.net - lastMonth.net;
  const spendDelta = thisMonth.expense - lastMonth.expense;
  const largestExpense = transactions
    .filter((item) => item.type === "expense")
    .reduce((max, item) => Math.max(max, item.amount), 0);
  const allCategories = [...new Set([...CATEGORY_OPTIONS, ...transactions.map((item) => item.category)])]
    .sort((left, right) => left.localeCompare(right));
  const topCategory = expenseCategories[0];
  const totalExpense = expenseCategories.reduce((sum, item) => sum + item.total, 0);
  const recentTransactions = [...transactions]
    .sort((left, right) => new Date(right.date) - new Date(left.date))
    .slice(0, 5);
  const recentIncomeCount = recentTransactions.filter((item) => item.type === "income").length;

  const summaryCards = [
    {
      label: "Total Balance",
      value: formatCurrency(totals.balance),
      detail: "Current position after combining income and spending activity.",
    },
    {
      label: "Income",
      value: formatCurrency(totals.income),
      detail: `${totals.incomeCount} inflow transactions captured in the dataset.`,
    },
    {
      label: "Expenses",
      value: formatCurrency(totals.expense),
      detail: `${totals.expenseCount} outflow transactions available for review.`,
    },
    {
      label: "Savings Rate",
      value: `${totals.income ? Math.round((totals.net / totals.income) * 100) : 0}%`,
      detail: `${formatCurrency(totals.net)} retained after expenses.`,
    },
  ];

  const insights = [
    {
      title: "Highest spending category",
      body: topCategory
        ? `${topCategory.category} leads with ${formatCurrency(
            topCategory.total
          )}, which is ${Math.round((topCategory.total / totalExpense) * 100)}% of tracked expenses.`
        : "Add expense entries to surface the most demanding category.",
    },
    {
      title: "Monthly comparison",
      body: `${monthName(transactions, 0)} expenses are ${
        spendDelta >= 0 ? "up" : "down"
      } ${formatCurrency(Math.abs(spendDelta))} compared with ${monthName(transactions, 1)}.`,
    },
    {
      title: "Cash flow observation",
      body:
        recentIncomeCount >= 2
          ? "Recent activity includes multiple inflows, which is helping stabilize the cash position."
          : "Recent activity leans toward expenses, so the next incoming payment will have a visible effect on balance.",
    },
  ];

  const editingTransaction = transactions.find((item) => item.id === editingId) || null;

  function handleLogin(credentials) {
    const match = demoUsers.find(
      (candidate) =>
        candidate.username === credentials.username.trim() &&
        candidate.password === credentials.password
    );

    if (!match) {
      setAuthError("Invalid username or password. Use one of the demo accounts below.");
      return;
    }

    setSession({
      id: match.id,
      name: match.name,
      username: match.username,
      role: match.role,
    });
    setAuthError("");
  }

  function handleLogout() {
    setSession(null);
    setModalOpen(false);
    setEditingId(null);
  }

  function openModal(id = null) {
    if (!isAdmin) {
      return;
    }

    setEditingId(id);
    setModalOpen(true);
  }

  function closeModal() {
    setEditingId(null);
    setModalOpen(false);
  }

  function handleSave(formState) {
    if (!isAdmin) {
      return;
    }

    const payload = {
      id: editingId || `tx-${Date.now()}`,
      date: formState.date,
      description: formState.description.trim(),
      category: formState.category,
      type: formState.type,
      amount: Number(formState.amount),
      notes: formState.notes.trim(),
    };

    if (!payload.date || !payload.description || !payload.category || !payload.amount) {
      return;
    }

    setTransactions((current) => {
      if (!editingId) {
        return [payload, ...current];
      }

      return current.map((item) => (item.id === editingId ? payload : item));
    });

    closeModal();
  }

  function handleDelete() {
    if (!isAdmin || !editingId) {
      return;
    }

    setTransactions((current) => current.filter((item) => item.id !== editingId));
    closeModal();
  }

  function handleReset() {
    if (!isAdmin) {
      return;
    }

    setTransactions(cloneSeed(initialTransactions));
    closeModal();
  }

  function handleExport(format) {
    const records = filteredTransactions;
    const filename = `northstar-transactions.${format}`;
    let content = "";
    let mimeType = "application/json";

    if (format === "json") {
      content = JSON.stringify(records, null, 2);
    } else {
      mimeType = "text/csv;charset=utf-8";
      const headers = ["date", "description", "category", "type", "amount", "notes"];
      const rows = records.map((record) =>
        headers
          .map((header) => `"${String(record[header] ?? "").replaceAll('"', '""')}"`)
          .join(",")
      );
      content = [headers.join(","), ...rows].join("\n");
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (!user) {
    return (
      <LoginScreen
        authError={authError}
        onLogin={handleLogin}
        onToggleTheme={() => setTheme((current) => (current === "night" ? "day" : "night"))}
        theme={theme}
      />
    );
  }

  return (
    <>
      <div className="page-shell">
        <div className="ambient ambient-left"></div>
        <div className="ambient ambient-right"></div>

        <header className="topbar">
          <div>
            <p className="eyebrow">Finance Dashboard UI</p>
            <h1>Northstar Money Desk</h1>
            <p className="subtle-copy">
              Track balances, spending patterns, and transaction activity with a
              clean React dashboard built on Vite.
            </p>
          </div>

          <div className="topbar-controls">
            <div className="account-chip">
              <span className="account-name">{user.name}</span>
              <span className="account-role">{capitalize(user.role)}</span>
            </div>
            <button
              className="ghost-button"
              type="button"
              onClick={() => setTheme((current) => (current === "night" ? "day" : "night"))}
            >
              {theme === "night" ? "Switch to day theme" : "Switch to night theme"}
            </button>
            <button className="ghost-button" type="button" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </header>

        <main className="dashboard">
          <section className="hero panel">
            <div className="hero-copy">
              <div className="role-banner">
                {isAdmin
                  ? "Admin access enabled. You can add, edit, delete, reset, and export data."
                  : "Viewer access enabled. You can inspect trends, filter the ledger, and export data."}
              </div>
              <div className="hero-balance">
                <p>Available balance</p>
                <h2>{formatCurrency(totals.balance)}</h2>
                <div className="delta-pill">
                  {delta >= 0 ? "+" : "-"}
                  {formatCurrency(Math.abs(delta))} vs last month
                </div>
              </div>
              <div className="hero-meta">
                <div>
                  <span className="meta-label">Tracked transactions</span>
                  <strong>{transactions.length} items</strong>
                </div>
                <div>
                  <span className="meta-label">Largest expense</span>
                  <strong>{formatCurrency(largestExpense)}</strong>
                </div>
              </div>
            </div>

            <div className="hero-chart">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">Trend</p>
                  <h3>6 month balance trajectory</h3>
                </div>
              </div>
              <TrendChart data={trendSeries} />
            </div>
          </section>

          <section className="summary-grid">
            {summaryCards.map((card) => (
              <article key={card.label} className="summary-card">
                <div>
                  <p className="summary-label">{card.label}</p>
                  <h3 className="summary-value">{card.value}</h3>
                </div>
                <p className="summary-detail">{card.detail}</p>
              </article>
            ))}
          </section>

          <section className="content-grid">
            <div className="left-column">
              <section className="panel">
                <div className="section-heading">
                  <div>
                    <p className="eyebrow">Breakdown</p>
                    <h3>Expense mix by category</h3>
                  </div>
                </div>
                <CategoryBreakdown categories={expenseCategories} />
              </section>

              <section className="panel">
                <div className="section-heading">
                  <div>
                    <p className="eyebrow">Insights</p>
                    <h3>Actionable observations</h3>
                  </div>
                </div>
                <div className="insights-grid">
                  {insights.map((insight) => (
                    <article key={insight.title} className="insight-card">
                      <h4>{insight.title}</h4>
                      <p>{insight.body}</p>
                    </article>
                  ))}
                </div>
              </section>
            </div>

            <section className="panel transactions-panel">
              <div className="section-heading transactions-heading">
                <div>
                  <p className="eyebrow">Ledger</p>
                  <h3>Transactions</h3>
                </div>

                <div className="heading-actions">
                  <button className="ghost-button" type="button" onClick={() => handleExport("json")}>
                    Export JSON
                  </button>
                  <button className="ghost-button" type="button" onClick={() => handleExport("csv")}>
                    Export CSV
                  </button>
                  {isAdmin ? (
                    <>
                      <button className="ghost-button warning-button" type="button" onClick={handleReset}>
                        Reset demo data
                      </button>
                      <button className="primary-button" type="button" onClick={() => openModal()}>
                        Add transaction
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="filters-grid">
                <label className="field">
                  <span>Search</span>
                  <input
                    type="search"
                    placeholder="Search description or category"
                    value={filters.search}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, search: event.target.value }))
                    }
                  />
                </label>

                <label className="field">
                  <span>Type</span>
                  <select
                    value={filters.type}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, type: event.target.value }))
                    }
                  >
                    <option value="all">All</option>
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </select>
                </label>

                <label className="field">
                  <span>Category</span>
                  <select
                    value={filters.category}
                    onChange={(event) =>
                      setFilters((current) => ({ ...current, category: event.target.value }))
                    }
                  >
                    <option value="all">All</option>
                    {allCategories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Sort by</span>
                  <select
                    value={sort.field}
                    onChange={(event) =>
                      setSort((current) => ({ ...current, field: event.target.value }))
                    }
                  >
                    <option value="date">Date</option>
                    <option value="amount">Amount</option>
                    <option value="category">Category</option>
                    <option value="description">Description</option>
                  </select>
                </label>

                <button
                  className="ghost-button field-button"
                  type="button"
                  onClick={() =>
                    setSort((current) => ({
                      ...current,
                      direction: current.direction === "asc" ? "desc" : "asc",
                    }))
                  }
                >
                  {sort.direction === "asc" ? "Ascending" : "Descending"}
                </button>
              </div>

              <div className="table-shell">
                <table className="transactions-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Description</th>
                      <th>Category</th>
                      <th>Type</th>
                      <th className="amount-column">Amount</th>
                      {isAdmin ? <th className="actions-column">Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTransactions.map((item) => (
                      <tr key={item.id}>
                        <td>{formatDate(item.date)}</td>
                        <td>
                          <div className="transaction-name">
                            <strong>{item.description}</strong>
                            <span className="transaction-note">{item.notes || "No note added"}</span>
                          </div>
                        </td>
                        <td>{item.category}</td>
                        <td>
                          <span className={`type-pill ${item.type}`}>{capitalize(item.type)}</span>
                        </td>
                        <td className="amount-cell">
                          {item.type === "expense" ? "-" : "+"}
                          {formatCurrency(item.amount)}
                        </td>
                        {isAdmin ? (
                          <td className="actions-cell">
                            <button className="edit-button" type="button" onClick={() => openModal(item.id)}>
                              Edit
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!filteredTransactions.length ? (
                <div className="empty-state">
                  <h4>No transactions match these filters</h4>
                  <p>Try clearing the search, changing the filters, or resetting the seed data.</p>
                </div>
              ) : null}
            </section>
          </section>
        </main>
      </div>

      {modalOpen ? (
        <TransactionModal
          categories={CATEGORY_OPTIONS}
          editingTransaction={editingTransaction}
          onClose={closeModal}
          onDelete={handleDelete}
          onSave={handleSave}
        />
      ) : null}
    </>
  );
}

function LoginScreen({ authError, onLogin, onToggleTheme, theme }) {
  const [credentials, setCredentials] = useState({ username: "admin", password: "admin123" });

  return (
    <div className="auth-shell">
      <div className="ambient ambient-left"></div>
      <div className="ambient ambient-right"></div>

      <section className="auth-panel panel">
        <div className="auth-copy">
          <p className="eyebrow">React + Vite</p>
          <h1>Northstar Money Desk</h1>
          <p className="subtle-copy">
            Sign in with a seeded demo account to explore the dashboard. Admin users can manage
            transactions, while viewers can inspect and export the data.
          </p>

          <div className="demo-users">
            {demoUsers.map((account) => (
              <article key={account.id} className="demo-user-card">
                <strong>{account.name}</strong>
                <span>{capitalize(account.role)}</span>
                <p>Username: {account.username}</p>
                <p>Password: {account.password}</p>
              </article>
            ))}
          </div>
        </div>

        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            onLogin(credentials);
          }}
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">Login</p>
              <h3>Demo credentials</h3>
            </div>
            <button className="ghost-button" type="button" onClick={onToggleTheme}>
              {theme === "night" ? "Day theme" : "Night theme"}
            </button>
          </div>

          <label className="field">
            <span>Username</span>
            <input
              type="text"
              value={credentials.username}
              onChange={(event) =>
                setCredentials((current) => ({ ...current, username: event.target.value }))
              }
              placeholder="admin"
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={credentials.password}
              onChange={(event) =>
                setCredentials((current) => ({ ...current, password: event.target.value }))
              }
              placeholder="admin123"
            />
          </label>

          {authError ? <p className="form-error">{authError}</p> : null}

          <button className="primary-button auth-submit" type="submit">
            Sign in
          </button>
        </form>
      </section>
    </div>
  );
}

function TrendChart({ data }) {
  if (!data.length) {
    return (
      <div className="empty-state compact-empty">
        <h4>No trend data</h4>
        <p>Add transactions to reveal the balance trend.</p>
      </div>
    );
  }

  const width = 640;
  const height = 290;
  const padding = { top: 28, right: 18, bottom: 44, left: 18 };
  const values = data.map((item) => item.balance);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || 1;
  const xStep = (width - padding.left - padding.right) / (data.length - 1 || 1);
  const yScale = (value) =>
    height - padding.bottom - ((value - min) / spread) * (height - padding.top - padding.bottom);
  const xScale = (index) => padding.left + xStep * index;

  const points = data.map((point, index) => ({
    x: xScale(index),
    y: yScale(point.balance),
    label: point.label,
    value: point.balance,
  }));

  const linePath = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
  const areaPath = `${linePath} L ${points.at(-1).x} ${height - padding.bottom} L ${
    points[0].x
  } ${height - padding.bottom} Z`;

  return (
    <div className="chart-surface">
      <svg className="trend-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Balance trend">
        <defs>
          <linearGradient id="trendGradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {Array.from({ length: 5 }, (_, index) => {
          const y = padding.top + ((height - padding.top - padding.bottom) / 4) * index;
          return (
            <line
              key={`grid-${index}`}
              className="grid-line"
              x1={padding.left}
              x2={width - padding.right}
              y1={y}
              y2={y}
            />
          );
        })}

        <path className="trend-area" d={areaPath} />
        <path className="trend-line" d={linePath} />

        {points.map((point) => (
          <g key={point.label}>
            <circle className="trend-point" cx={point.x} cy={point.y} r="5" />
            <text className="axis-label" x={point.x} y={height - 14} textAnchor="middle">
              {point.label}
            </text>
          </g>
        ))}

        <text
          className="trend-callout"
          x={points.at(-1).x}
          y={points.at(-1).y - 14}
          textAnchor="end"
        >
          {formatCurrency(points.at(-1).value)}
        </text>
      </svg>
    </div>
  );
}

function CategoryBreakdown({ categories }) {
  const totalExpense = categories.reduce((sum, item) => sum + item.total, 0);

  if (!categories.length || !totalExpense) {
    return (
      <div className="empty-state compact-empty">
        <h4>No breakdown available</h4>
        <p>Create or restore expense entries to populate the chart.</p>
      </div>
    );
  }

  let currentAngle = 0;
  const segments = categories.map((item, index) => {
    const degrees = (item.total / totalExpense) * 360;
    const segment = {
      ...item,
      color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
      start: currentAngle,
      end: currentAngle + degrees,
    };
    currentAngle += degrees;
    return segment;
  });

  return (
    <div className="breakdown-layout">
      <div className="donut-card">
        <div
          className="donut-ring"
          style={{
            background: `conic-gradient(${segments
              .map((segment) => `${segment.color} ${segment.start}deg ${segment.end}deg`)
              .join(", ")})`,
          }}
        >
          <div className="donut-center">
            <div>
              <p className="summary-label">Total spend</p>
              <strong>{formatCurrency(totalExpense)}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="legend-list">
        {segments.map((segment) => {
          const percent = Math.round((segment.total / totalExpense) * 100);
          return (
            <article key={segment.category} className="legend-item">
              <div className="legend-label-row">
                <strong>
                  <span className="legend-swatch" style={{ background: segment.color }}></span>
                  {segment.category}
                </strong>
                <span>
                  {formatCurrency(segment.total)} · {percent}%
                </span>
              </div>
              <div className="legend-meter">
                <div
                  className="legend-fill"
                  style={{ width: `${percent}%`, background: segment.color }}
                ></div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function TransactionModal({ categories, editingTransaction, onClose, onDelete, onSave }) {
  const [formState, setFormState] = useState(() =>
    editingTransaction
      ? {
          ...editingTransaction,
          amount: String(editingTransaction.amount),
        }
      : {
          ...emptyForm,
          date: todayValue(),
        }
  );

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onClick={(event) => (event.target === event.currentTarget ? onClose() : null)}
    >
      <section className="modal-card" aria-modal="true" role="dialog" aria-labelledby="modal-title">
        <div className="modal-head">
          <div>
            <p className="eyebrow">Admin controls</p>
            <h3 id="modal-title">{editingTransaction ? "Edit transaction" : "Add transaction"}</h3>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close form">
            x
          </button>
        </div>

        <form
          className="form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            onSave(formState);
          }}
        >
          <label className="field">
            <span>Date</span>
            <input
              type="date"
              required
              value={formState.date}
              onChange={(event) => setFormState((current) => ({ ...current, date: event.target.value }))}
            />
          </label>

          <label className="field">
            <span>Description</span>
            <input
              type="text"
              required
              maxLength="50"
              value={formState.description}
              onChange={(event) =>
                setFormState((current) => ({ ...current, description: event.target.value }))
              }
            />
          </label>

          <label className="field">
            <span>Category</span>
            <select
              value={formState.category}
              onChange={(event) => setFormState((current) => ({ ...current, category: event.target.value }))}
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Type</span>
            <select
              value={formState.type}
              onChange={(event) => setFormState((current) => ({ ...current, type: event.target.value }))}
            >
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </label>

          <label className="field">
            <span>Amount</span>
            <input
              type="number"
              min="1"
              step="1"
              required
              value={formState.amount}
              onChange={(event) => setFormState((current) => ({ ...current, amount: event.target.value }))}
            />
          </label>

          <label className="field full-span">
            <span>Notes</span>
            <textarea
              rows="3"
              maxLength="120"
              value={formState.notes}
              onChange={(event) => setFormState((current) => ({ ...current, notes: event.target.value }))}
            />
          </label>

          <div className="modal-actions full-span">
            <p className="form-hint">
              {editingTransaction
                ? "Update any field and save the changes."
                : "Create a new transaction to demonstrate admin actions."}
            </p>
            <div className="action-row">
              {editingTransaction ? (
                <button className="ghost-button warning-button" type="button" onClick={onDelete}>
                  Delete
                </button>
              ) : null}
              <button className="ghost-button" type="button" onClick={onClose}>
                Cancel
              </button>
              <button className="primary-button" type="submit">
                Save transaction
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}

function loadTheme() {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    return raw ? JSON.parse(raw) : "day";
  } catch (error) {
    return "day";
  }
}

function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return cloneSeed(initialTransactions);
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : cloneSeed(initialTransactions);
  } catch (error) {
    return cloneSeed(initialTransactions);
  }
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function persistValue(key, value) {
  try {
    if (value === null) {
      localStorage.removeItem(key);
      return;
    }

    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    return;
  }
}

function todayValue() {
  return new Date().toISOString().slice(0, 10);
}

function cloneSeed(value) {
  return JSON.parse(JSON.stringify(value));
}
