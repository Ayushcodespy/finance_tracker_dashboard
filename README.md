# Northstar Finance Dashboard

A React + Vite finance dashboard built for the assignment brief. The app focuses on clean UI composition, role-aware interactions, responsive layout, and practical frontend state management using seeded data modules.

## Stack

- React
- Vite
- Plain CSS
- Seed data modules:
  - `src/data/transactions.data.js`
  - `src/data/users.data.js`

## Features

- Login screen with seeded demo users and passwords
- Role-based access based on the authenticated user
- Summary cards for total balance, income, expenses, and savings rate
- Time-based balance trend visualization
- Categorical expense breakdown visualization
- Search, filter, and sort controls for the transactions table
- Admin-only add, edit, delete, and reset actions
- Viewer-safe read-only mode
- Insights section with spending and monthly comparison observations
- Theme toggle
- Local storage persistence for:
  - signed-in session
  - transaction edits
  - selected theme
- Export filtered transaction data as JSON or CSV

## Demo login credentials

- Admin
  - Username: `admin`
  - Password: `admin123`
- Viewer
  - Username: `viewer`
  - Password: `viewer123`

## Project structure

- `index.html` bootstraps the Vite app
- `src/main.jsx` mounts React
- `src/App.jsx` contains the login flow, dashboard layout, and interactive UI state
- `src/lib/dashboard.js` contains reusable data and chart helpers
- `src/data/transactions.data.js` contains seeded transaction data
- `src/data/users.data.js` contains seeded user credentials and roles
- `src/styles.css` contains the visual system and responsive styling

## State approach

The app uses React state for:

- authenticated user session
- transactions
- filters
- sorting
- modal/editing state
- theme selection

Seed data comes from `transactions.data.js`, and browser `localStorage` is used to preserve demo changes across reloads without a backend.

## Run locally

1. Install dependencies:

```bash
npm install
```

2. Start the Vite dev server:

```bash
npm run dev
```

3. Build for production:

```bash
npm run build
```

## Notes

- Authentication is intentionally mocked on the frontend for assignment purposes.
- Credentials are stored in a local seed file and are not production secure.
- I chose the `transactions.data.js` approach instead of SQLite because this is a frontend-only evaluation and the data-module approach keeps the project simpler to review and run.
