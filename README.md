## anh's AI

Client-side Next.js app to upload ad creative data, configure weights, and rank creatives.

### Stack
- Next.js 14 (App Router) + TypeScript
- TailwindCSS
- Lightweight shadcn-like UI primitives (in `components/ui`)
- PapaParse (CSV), xlsx (XLSX)
- Zustand state, Vitest tests

### Getting Started
```bash
npm install
npm run dev
```

### Initial Setup Commands (if starting from scratch)
```bash
# Create app
npx create-next-app@latest creative-analysis --ts --eslint --src-dir=false --use-npm --app --tailwind=false

# Tailwind
npx tailwindcss init -p

# shadcn/ui (optional if you want the full lib; this project ships minimal primitives)
npx shadcn@latest init
```

Then ensure Tailwind content includes `app`, `components`, and `lib`, and add CSS to `app/globals.css` as in this repo.

### Development
```bash
npm run dev
npm run test
```

### Features
- Upload CSV/XLSX or paste Google Sheet URL (CSV export helper)
- Field mapping for required columns
- Weight sliders (sum to 1), volume tempering toggle
- Ranking table with sortable columns, details drawer, export CSV, copy top 10 IDs
- Persistence to localStorage (weights, mapping, currency)

### Folder Structure
- `app/page.tsx`: Tabs container
- `components/upload/*`: upload flow (file, Google Sheets, mapping, preview)
- `components/config/*`: weights, options, summary
- `components/ranking/*`: table, export, details drawer
- `lib/parsing.ts`: parsers, mapping heuristics
- `lib/metrics.ts`: metrics, normalization, scoring, confidence
- `lib/utils.ts`: helpers
- `types.ts`: types

### Notes
- CPA/CTR/CVR guards against zero division
- When any metric has no variance, normalization returns 0.5 and shows a warning
- If conversions are zero for all rows, a callout appears in Ranking


// trigger fresh deployment
// force fresh deployment Mon Oct 20 13:08:49 EEST 2025
