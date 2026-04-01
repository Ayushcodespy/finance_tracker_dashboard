import { BASE_BALANCE } from "../data/transactions.data";

export const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const monthFormatter = new Intl.DateTimeFormat("en-IN", { month: "short" });

export function formatCurrency(value) {
  return currencyFormatter.format(value || 0);
}

export function formatDate(value) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function getTotals(transactions) {
  return transactions.reduce(
    (accumulator, item) => {
      if (item.type === "income") {
        accumulator.income += item.amount;
        accumulator.incomeCount += 1;
      } else {
        accumulator.expense += item.amount;
        accumulator.expenseCount += 1;
      }

      accumulator.net = accumulator.income - accumulator.expense;
      accumulator.balance = BASE_BALANCE + accumulator.net;
      return accumulator;
    },
    {
      income: 0,
      expense: 0,
      net: 0,
      balance: BASE_BALANCE,
      incomeCount: 0,
      expenseCount: 0,
    }
  );
}

export function getFilteredTransactions(transactions, filters, sort) {
  return [...transactions]
    .filter((item) => {
      if (filters.type !== "all" && item.type !== filters.type) {
        return false;
      }

      if (filters.category !== "all" && item.category !== filters.category) {
        return false;
      }

      if (!filters.search) {
        return true;
      }

      const haystack = `${item.description} ${item.category} ${item.notes || ""}`.toLowerCase();
      return haystack.includes(filters.search.toLowerCase());
    })
    .sort((left, right) => compareTransactions(left, right, sort));
}

export function compareTransactions(left, right, sort) {
  const direction = sort.direction === "asc" ? 1 : -1;

  if (sort.field === "date") {
    return (new Date(left.date) - new Date(right.date)) * direction;
  }

  if (sort.field === "amount") {
    return (left.amount - right.amount) * direction;
  }

  return String(left[sort.field] || "")
    .toLowerCase()
    .localeCompare(String(right[sort.field] || "").toLowerCase()) * direction;
}

export function getExpenseCategoryTotals(transactions) {
  const totals = new Map();

  transactions
    .filter((item) => item.type === "expense")
    .forEach((item) => {
      totals.set(item.category, (totals.get(item.category) || 0) + item.amount);
    });

  return [...totals.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((left, right) => right.total - left.total);
}

export function getMonthlySeries(transactions, count) {
  const monthlyMap = buildMonthlyMap(transactions, count);
  let runningBalance = BASE_BALANCE;

  return Array.from(monthlyMap.values()).map((entry) => {
    runningBalance += entry.income - entry.expense;
    return {
      ...entry,
      balance: runningBalance,
    };
  });
}

export function getMonthSnapshot(transactions, monthsAgo) {
  const entry = Array.from(buildMonthlyMap(transactions, monthsAgo + 2).values()).at(
    -(monthsAgo + 1)
  );

  return entry || {
    income: 0,
    expense: 0,
    net: 0,
    label: monthName(transactions, monthsAgo),
  };
}

export function monthName(transactions, monthsAgo) {
  const date = getAnchorDate(transactions);
  date.setMonth(date.getMonth() - monthsAgo);
  return monthFormatter.format(date);
}

export function getAnchorDate(transactions) {
  const latest = transactions.reduce((max, item) => {
    const value = new Date(item.date);
    return value > max ? value : max;
  }, new Date(0));

  return latest.getTime() > 0 ? latest : new Date();
}

function buildMonthlyMap(transactions, count) {
  const map = new Map();
  const anchor = getAnchorDate(transactions);

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(anchor.getFullYear(), anchor.getMonth() - offset, 1);
    const key = monthKey(date);
    map.set(key, {
      key,
      label: monthFormatter.format(date),
      income: 0,
      expense: 0,
      net: 0,
    });
  }

  transactions.forEach((item) => {
    const key = monthKey(new Date(item.date));
    if (!map.has(key)) {
      return;
    }

    const entry = map.get(key);
    if (item.type === "income") {
      entry.income += item.amount;
    } else {
      entry.expense += item.amount;
    }

    entry.net = entry.income - entry.expense;
  });

  return map;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
