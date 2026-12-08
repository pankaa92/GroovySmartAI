# FinSmart AI — Smart Personal Finance Tracker

**Tagline:** *Take Control of Your Money. Build a Smarter Financial Future.*

FinSmart AI is a free-first, privacy-centric personal finance web application built with React, TypeScript, Tailwind CSS, Recharts, Tesseract.js, PapaParse, SheetJS, and Firebase (Authentication + Cloud Firestore on the Spark free tier).

---

## 1. Strict ₹0-Budget Architecture

- **Frontend Hosting:** Cloudflare Pages free tier (static SPA from `dist/`).
- **Authentication & Database:** Firebase Authentication + Cloud Firestore on the Spark free plan (no Cloud Functions, no paid server).
- **Receipt OCR:** Browser-local `tesseract.js` (images never leave the browser).
- **CSV / Excel Import & Export:** Browser-local `papaparse` and `xlsx`.
- **AI Finance Assistant:** Deterministic `LocalFinanceAssistant` running in-browser over the user's verified records. `OptionalExternalAIAdapter` is disabled by default.

### Free-Tier Limitations
- **Firestore Daily Quotas (Spark / Enterprise Free Tier):** Daily caps on read, write, and real-time update units reset daily at midnight Pacific.
- **No Automated Bank Scraping:** Manual entry, CSV/Excel statement import, and local receipt OCR are supported without storing bank passwords, UPI PINs, or CVVs.
- **No Paid Email/SMS Alerts:** Due-bill and budget alerts appear as in-app notifications.

---

## 2. Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## 3. Firebase Configuration & Authentication Setup

1. Ensure `firebase-applet-config.json` contains your Firebase project's web credentials (`projectId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, etc.).
2. In **Firebase Console → Authentication → Sign-in method**:
   - Enable **Google** sign-in.
   - Enable **Email/Password** sign-in (required for email registration, login, and password reset).
3. In **Firebase Console → Authentication → Settings → Authorized domains**, ensure `localhost` and your Cloudflare Pages domain (`*.pages.dev`) are allowlisted.
4. Deploy Firestore Security Rules (`firestore.rules`) and composite indexes (`firestore.indexes.json`):
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```

---

## 4. Firestore Database Structure

- `users/{userId}` — Private profile, currency, theme, formatting preferences.
- `users/{userId}/accounts/{accountId}` — Financial accounts with integer minor-unit balances (`currentBalanceMinor`).
- `users/{userId}/categories/{categoryId}` — User transaction categories.
- `users/{userId}/transactions/{transactionId}` — Income, expense, transfer, refund, investment, and loan repayment entries.
- `users/{userId}/budgets/{budgetId}` — Monthly, weekly, and custom-period budgets.
- `users/{userId}/savingsGoals/{goalId}` — Savings targets and progress.
- `users/{userId}/recurringPayments/{paymentId}` — Recurring bills and subscriptions.
- `users/{userId}/imports/{importId}` — CSV/Excel import batch summaries.
- `users/{userId}/notifications/{notificationId}` — In-app alerts.
- `publicCategories/{categoryId}` — Public read-only category templates.

---

## 5. Testing & Security Verification

### Lint Security Rules
```bash
npx eslint firestore.rules
```

### TypeScript & Production Build
```bash
npm run lint
npm run build
```

### Emulator Security Rules Tests (Cross-User Isolation + Dirty Dozen)
```bash
npm install --save-dev @firebase/rules-unit-testing vitest
firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
```

---

## 6. GitHub & Cloudflare Pages Deployment

1. Push repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial FinSmart AI release"
   git branch -M main
   git remote add origin <YOUR_GITHUB_REPO_URL>
   git push -u origin main
   ```
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - Select your GitHub repository.
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - `public/_redirects` routes all SPA paths cleanly to `/index.html`.

---

## 7. Enabling Optional External AI in the Future

`src/services/financeAssistantService.ts` exports `FinanceAssistantService` with `LocalFinanceAssistant` and `OptionalExternalAIAdapter` (disabled by default). To integrate an external LLM safely later:
1. Deploy a lightweight backend proxy (e.g., Cloudflare Worker free tier) holding the API key in server secrets — never in `VITE_*` frontend variables.
2. Verify the user's Firebase ID token on the Worker, enforce per-user rate limits, and forward only aggregated anonymous totals rather than raw PII.
