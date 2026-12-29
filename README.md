# MII Pitch Record

Tracks the stock pitches made at Michigan Interactive Investments: who presented each one, how it did against the market, and how a fund holding all of them would have performed.

- **Pitches:** every pitch by year, with its return over its own horizon.
- **Members:** a directory with each person's class year, major, workplace, LinkedIn and track record.
- **Club fund:** every measured pitch run as one portfolio, compared with the S&P 500, Nasdaq-100 and Russell 2000, and a form for trying another stock.
- **Official portfolio and challenge:** what the club actually holds, and a challenge to build a better version, scored with real prices.
- **Resources:** study guides, case studies and practice questions.
- **Board positions:** each vice president can change only the pages for their own job.
- **Uploads:** members add PowerPoint or PDF decks. Clear ones are read and added automatically; the rest wait for an admin.

Only `@umich.edu` addresses and one admin account can sign in. Access is enforced on the server and by row level security in the database.

## Built with

Next.js (App Router), TypeScript, Tailwind CSS, Supabase, Vercel, and Alpaca for US prices.

## Setup

1. `npm install`
2. Create a Supabase project and run the files in `supabase/migrations` in order.
3. Copy `.env.example` to `.env.local` and fill it in.
4. `npm run dev`

`npm test` runs the tests and `npm run typecheck` checks the types.

Club data, member details and pitch decks are not part of this repository.
