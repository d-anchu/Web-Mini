(() => {
  const STORAGE_KEY = 'expenseTracker.transactions';

  const CATEGORIES = {
    expense: ['Food', 'Travel', 'Shopping', 'Bills', 'Health', 'Entertainment', 'Other'],
    income: ['Salary', 'Allowance', 'Freelance', 'Other']
  };

  const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR'
  });

  // Application State (single source of truth; totals are never read back from the DOM)
  let transactions = [];
  const filters = {
    type: 'all',
    category: 'all',
    month: ''
  };
  let editingId = null;

  // DOM Elements
  const form = document.getElementById('transaction-form');
  const formHeading = document.getElementById('form-heading');
  const typeInput = document.getElementById('type');
  const descInput = document.getElementById('description');
  const amountInput = document.getElementById('amount');
  const dateInput = document.getElementById('date');
  const categoryInput = document.getElementById('category');
  const submitBtn = document.getElementById('submit-btn');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');

  const errorEls = {
    type: document.getElementById('error-type'),
    description: document.getElementById('error-description'),
    amount: document.getElementById('error-amount'),
    date: document.getElementById('error-date'),
    category: document.getElementById('error-category')
  };

  const totalBalanceEl = document.getElementById('total-balance');
  const totalIncomeEl = document.getElementById('total-income');
  const totalExpenseEl = document.getElementById('total-expense');

  const filterTypeEl = document.getElementById('filter-type');
  const filterCategoryEl = document.getElementById('filter-category');
  const filterMonthEl = document.getElementById('filter-month');

  const transactionListEl = document.getElementById('transaction-list');
  const transactionCountEl = document.getElementById('transaction-count');
  const emptyStateEl = document.getElementById('empty-state');

  const breakdownListEl = document.getElementById('breakdown-list');
  const breakdownEmptyEl = document.getElementById('breakdown-empty');

  // Helpers
  function getTodayISO() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function formatCurrency(paise) {
    return currencyFormatter.format(paise / 100);
  }

  // Convert rupees to integer paise to prevent floating-point rounding errors
  function toPaise(amount) {
    return Math.round(Number(amount) * 100);
  }

  function generateId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // Storage: safely read/write localStorage; corrupt or missing data falls back to []
  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.description === 'string' &&
          typeof item.amount === 'number' &&
          Number.isFinite(item.amount) &&
          (item.type === 'income' || item.type === 'expense') &&
          typeof item.category === 'string' &&
          typeof item.date === 'string'
      );
    } catch {
      return [];
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    } catch {
      // Ignore storage quota or access errors
    }
  }

  // Validation: returns a map of { fieldName: errorMessage }
  function validate(input) {
    const errors = {};
    const desc = input.description.trim();
    if (!desc) {
      errors.description = 'Description is required.';
    } else if (desc.length > 50) {
      errors.description = 'Description must be 50 characters or less.';
    }

    const rawAmount = String(input.amount).trim();
    const numAmount = Number(rawAmount);
    if (!rawAmount) {
      errors.amount = 'Amount is required.';
    } else if (!Number.isFinite(numAmount) || numAmount <= 0) {
      errors.amount = 'Amount must be greater than 0.';
    } else if (!/^\d+(\.\d{1,2})?$/.test(rawAmount)) {
      errors.amount = 'Amount can have at most 2 decimal places.';
    }

    if (!input.category) {
      errors.category = 'Category is required.';
    }

    if (!input.date) {
      errors.date = 'Date is required.';
    }

    return errors;
  }

  function clearErrors() {
    Object.values(errorEls).forEach((el) => {
      el.textContent = '';
    });
  }

  function showErrors(errors) {
    clearErrors();
    Object.entries(errors).forEach(([field, msg]) => {
      if (errorEls[field]) {
        errorEls[field].textContent = msg;
      }
    });
  }

  // State Mutations
  function addTransaction(data) {
    const tx = {
      id: generateId(),
      description: data.description.trim(),
      amount: Number(Number(data.amount).toFixed(2)),
      type: data.type,
      category: data.category,
      date: data.date
    };
    transactions.push(tx);
    saveData();
    render();
  }

  function updateTransaction(id, data) {
    const idx = transactions.findIndex((t) => t.id === id);
    if (idx === -1) return;
    transactions[idx] = {
      id,
      description: data.description.trim(),
      amount: Number(Number(data.amount).toFixed(2)),
      type: data.type,
      category: data.category,
      date: data.date
    };
    saveData();
    render();
  }

  function deleteTransaction(id) {
    transactions = transactions.filter((t) => t.id !== id);
    if (editingId === id) {
      exitEditMode();
    }
    saveData();
    render();
  }

  // Filtering & Sorting: combines active filters and sorts newest first
  function applyFilters() {
    return transactions
      .filter((tx) => {
        if (filters.type !== 'all' && tx.type !== filters.type) return false;
        if (filters.category !== 'all' && tx.category !== filters.category) return false;
        if (filters.month && !tx.date.startsWith(filters.month)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  // Rendering
  function populateCategorySelect(type, selectedValue) {
    const options = CATEGORIES[type] || [];
    categoryInput.textContent = '';
    options.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      categoryInput.appendChild(opt);
    });
    if (selectedValue && options.includes(selectedValue)) {
      categoryInput.value = selectedValue;
    }
  }

  function populateFilterCategories() {
    const current = filterCategoryEl.value;
    const allCats = Array.from(new Set([...CATEGORIES.expense, ...CATEGORIES.income]));
    filterCategoryEl.textContent = '';

    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'All Categories';
    filterCategoryEl.appendChild(allOpt);

    allCats.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      filterCategoryEl.appendChild(opt);
    });

    if (allCats.includes(current)) {
      filterCategoryEl.value = current;
    } else {
      filterCategoryEl.value = 'all';
      filters.category = 'all';
    }
  }

  function renderSummary() {
    let incomePaise = 0;
    let expensePaise = 0;

    transactions.forEach((tx) => {
      const p = toPaise(tx.amount);
      if (tx.type === 'income') {
        incomePaise += p;
      } else {
        expensePaise += p;
      }
    });

    const balancePaise = incomePaise - expensePaise;
    totalIncomeEl.textContent = formatCurrency(incomePaise);
    totalExpenseEl.textContent = formatCurrency(expensePaise);
    totalBalanceEl.textContent = formatCurrency(balancePaise);
  }

  function renderList(visible) {
    transactionListEl.textContent = '';
    transactionCountEl.textContent = String(visible.length);

    if (visible.length === 0) {
      emptyStateEl.classList.remove('hidden');
      return;
    }

    emptyStateEl.classList.add('hidden');

    visible.forEach((tx) => {
      const li = document.createElement('li');
      li.className = `transaction-item ${tx.type}`;
      li.dataset.id = tx.id;

      const info = document.createElement('div');
      info.className = 'tx-info';

      const desc = document.createElement('div');
      desc.className = 'tx-desc';
      desc.textContent = tx.description;

      const meta = document.createElement('div');
      meta.className = 'tx-meta';
      const catSpan = document.createElement('span');
      catSpan.textContent = tx.category;
      const dateSpan = document.createElement('span');
      dateSpan.textContent = tx.date;
      meta.appendChild(catSpan);
      meta.appendChild(dateSpan);

      info.appendChild(desc);
      info.appendChild(meta);

      const right = document.createElement('div');
      right.className = 'tx-right';

      const amount = document.createElement('span');
      amount.className = `tx-amount ${tx.type === 'income' ? 'income-text' : 'expense-text'}`;
      const sign = tx.type === 'income' ? '+' : '-';
      amount.textContent = `${sign}${formatCurrency(toPaise(tx.amount))}`;

      const actions = document.createElement('div');
      actions.className = 'tx-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-icon btn-edit';
      editBtn.dataset.action = 'edit';
      editBtn.textContent = 'Edit';

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn-icon btn-delete';
      deleteBtn.dataset.action = 'delete';
      deleteBtn.textContent = 'Delete';

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      right.appendChild(amount);
      right.appendChild(actions);

      li.appendChild(info);
      li.appendChild(right);
      transactionListEl.appendChild(li);
    });
  }

  function renderBreakdown(visible) {
    breakdownListEl.textContent = '';

    const expenses = visible.filter((tx) => tx.type === 'expense');
    if (expenses.length === 0) {
      breakdownEmptyEl.classList.remove('hidden');
      return;
    }

    breakdownEmptyEl.classList.add('hidden');

    const totalsByCat = {};
    let totalExpensePaise = 0;

    expenses.forEach((tx) => {
      const p = toPaise(tx.amount);
      totalsByCat[tx.category] = (totalsByCat[tx.category] || 0) + p;
      totalExpensePaise += p;
    });

    const sorted = Object.entries(totalsByCat).sort((a, b) => b[1] - a[1]);

    sorted.forEach(([category, paise]) => {
      const pct = totalExpensePaise > 0 ? Math.round((paise / totalExpensePaise) * 100) : 0;

      const item = document.createElement('div');
      item.className = 'breakdown-item';

      const header = document.createElement('div');
      header.className = 'breakdown-header';

      const label = document.createElement('span');
      label.textContent = `${category} (${pct}%)`;

      const value = document.createElement('span');
      value.textContent = formatCurrency(paise);

      header.appendChild(label);
      header.appendChild(value);

      const track = document.createElement('div');
      track.className = 'bar-track';

      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      fill.style.width = `${pct}%`;

      track.appendChild(fill);
      item.appendChild(header);
      item.appendChild(track);
      breakdownListEl.appendChild(item);
    });
  }

  function render() {
    const visible = applyFilters();
    renderSummary();
    renderList(visible);
    renderBreakdown(visible);
  }

  // Edit Mode
  function enterEditMode(tx) {
    editingId = tx.id;
    formHeading.textContent = 'Edit Transaction';
    submitBtn.textContent = 'Update Transaction';
    cancelEditBtn.classList.remove('hidden');

    typeInput.value = tx.type;
    populateCategorySelect(tx.type, tx.category);
    descInput.value = tx.description;
    amountInput.value = String(tx.amount);
    dateInput.value = tx.date;
    clearErrors();
    descInput.focus();
  }

  function exitEditMode() {
    editingId = null;
    formHeading.textContent = 'Add Transaction';
    submitBtn.textContent = 'Add Transaction';
    cancelEditBtn.classList.add('hidden');
    form.reset();
    typeInput.value = 'expense';
    populateCategorySelect('expense');
    dateInput.value = getTodayISO();
    clearErrors();
  }

  // Event Listeners
  typeInput.addEventListener('change', () => {
    populateCategorySelect(typeInput.value);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = {
      type: typeInput.value,
      description: descInput.value,
      amount: amountInput.value,
      category: categoryInput.value,
      date: dateInput.value
    };

    const errors = validate(input);
    if (Object.keys(errors).length > 0) {
      showErrors(errors);
      return;
    }

    clearErrors();
    if (editingId) {
      updateTransaction(editingId, input);
      exitEditMode();
    } else {
      addTransaction(input);
      form.reset();
      typeInput.value = 'expense';
      populateCategorySelect('expense');
      dateInput.value = getTodayISO();
    }
  });

  cancelEditBtn.addEventListener('click', exitEditMode);

  filterTypeEl.addEventListener('change', () => {
    filters.type = filterTypeEl.value;
    render();
  });

  filterCategoryEl.addEventListener('change', () => {
    filters.category = filterCategoryEl.value;
    render();
  });

  filterMonthEl.addEventListener('change', () => {
    filters.month = filterMonthEl.value;
    render();
  });

  // One delegated click listener on the list for edit and delete
  transactionListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const item = btn.closest('.transaction-item');
    if (!item) return;
    const id = item.dataset.id;

    if (btn.dataset.action === 'edit') {
      const tx = transactions.find((t) => t.id === id);
      if (tx) enterEditMode(tx);
    } else if (btn.dataset.action === 'delete') {
      if (window.confirm('Delete this transaction?')) {
        deleteTransaction(id);
      }
    }
  });

  // Initialize
  function init() {
    transactions = loadData();
    populateCategorySelect('expense');
    populateFilterCategories();
    dateInput.value = getTodayISO();
    render();
  }

  init();
})();
