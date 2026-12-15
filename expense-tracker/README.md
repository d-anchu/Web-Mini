# Expense Tracker

A single-page vanilla HTML/CSS/JavaScript app to record income and expenses, view your balance, filter transactions, and inspect category spending.

## Features

- **Add, Edit & Delete**: Manage transactions with inline field validation and delete confirmation.
- **Summary Cards**: View total balance, total income, and total expense across all transactions.
- **Filters**: Combine type, category, and month filters.
- **Expense Breakdown**: CSS progress bars showing category spending for the active filters.
- **Persistence**: Transactions are saved in `localStorage` under `expenseTracker.transactions`.
- **Responsive & Accessible**: Two-column layout on desktop, single-column below `768px` (tested down to `360px`), keyboard-navigable with labelled inputs.

## Project Structure

```
expense-tracker/
├── index.html   # Page structure and semantic landmarks
├── style.css    # Theme variables, responsive layout, and breakdown bars
├── script.js    # State, localStorage persistence, validation, and DOM rendering
└── README.md    # Project overview and usage
```

## Architecture

`User event -> Handler -> Validate -> Update state -> Save (localStorage) -> Render`

- **State** is the single source of truth (`transactions`, `filters`, `editingId`).
- **Arithmetic** is performed in integer paise (`amount * 100`) to avoid floating-point rounding errors.
- **Security**: User-entered text is always inserted with `textContent` (never `innerHTML`).

## Running the App

Open `index.html` directly in any modern web browser—no build step or server required.
