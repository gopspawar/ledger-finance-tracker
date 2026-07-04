# Ledger — a passbook-style income & expense tracker

A full-stack personal finance tracker built with plain HTML/CSS/JS on the
frontend and **Supabase** (PostgreSQL + Auth) on the backend. No build step,
no framework — open the files or deploy them as-is.

## Features

- 🔐 Email/password sign up & login (Supabase Auth)
- ☁️ Cloud database — every entry is stored in Postgres, not local storage
- 📊 Dashboard with income/expense/balance stats and a doughnut chart
- 📅 Monthly view, filtering by month/category/type/search text
- 📈 Reports tab: spending-by-category pie chart + 6-month income/expense trend
- 🏷️ Custom categories with icon + color, separate for income and expense
- 🔍 Search & filters on the full transaction ledger
- 📄 Export to Excel (.xlsx) and PDF
- 🌙 Dark / ☀️ light mode toggle (saved per browser)
- 📱 Fully responsive, mobile-first layout
- 💰 Per-category monthly budgets with progress bars
- 🔔 In-app alerts when a category goes over budget
- 🚀 Static files only — deployable on GitHub Pages, Netlify, or Vercel

## Folder structure

```
finance-tracker/
├── index.html          Login / signup page
├── app.html             Main dashboard (protected — redirects to index.html if not logged in)
├── css/
│   └── styles.css       All styling (dark + light themes)
├── js/
│   ├── config.js        ← put your Supabase URL + anon key here
│   ├── supabaseClient.js
│   ├── theme.js
│   ├── auth.js
│   └── app.js            All dashboard logic (CRUD, charts, budgets, export)
├── sql/
│   └── schema.sql        Run this once in Supabase's SQL editor
└── README.md
```

## 1. Create your Supabase project

1. Go to [supabase.com](https://supabase.com) and create a free account.
2. Click **New project**, pick a name/region/password, and wait ~2 minutes for it to spin up.
3. Open **SQL Editor → New query**, paste the entire contents of `sql/schema.sql`, and click **Run**.
   This creates the `profiles`, `categories`, `transactions`, and `budgets` tables, turns on
   Row Level Security so users can only ever see their own data, and adds a helper function
   that seeds sensible starter categories (Salary, Food, Rent, etc.).
4. Go to **Settings → API** and copy the **Project URL** and the **anon public** key.
5. Open `js/config.js` and paste them in:

   ```js
   const SUPABASE_CONFIG = {
     url: "https://xxxxxxxxxxxx.supabase.co",
     anonKey: "eyJhbGciOi..."
   };
   ```

6. (Optional but recommended) In **Authentication → Providers → Email**, turn off
   "Confirm email" while you're testing locally, so new sign-ups get a session
   immediately instead of needing to click a confirmation link.

## 2. Run it locally

No build step needed — just serve the folder:

- Double-click `index.html`, **or**
- Open the folder in VS Code and click "Go Live" (Live Server extension), **or**
- `python3 -m http.server 8000` from inside the folder, then visit `localhost:8000`

Sign up with an email + password, and you'll land on the dashboard with your
starter categories already in place.

## 3. Deploy it

**Netlify:** drag-and-drop the whole `finance-tracker` folder onto
[app.netlify.com/drop](https://app.netlify.com/drop) — done.

**GitHub Pages:** push this folder to a repo, then in
**Settings → Pages** set the source to your `main` branch / root folder.

Because Supabase Auth's Row Level Security handles access control, you can
safely deploy the anon key in your frontend code — it can only ever act on
behalf of the currently signed-in user.

## 4. Currency & formatting

Amounts are formatted as ₹ (Indian Rupee) using `en-IN` locale formatting
throughout. To use a different currency, update the `fmtINR()` function in
`js/app.js` and the amount labels in `app.html`.

## Notes on the design

The visual language is a digital take on an Indian bank passbook: dashed
"perforated" rule lines between entries, an ink-and-gold color palette, and a
running-balance column on the full transaction ledger — same idea as a
teller stamping each line as it's entered.
