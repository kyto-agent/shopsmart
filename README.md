# ShopSmart — a tiny commerce project

One page, no framework, no login. You type what is in your basket once and it gives you:

1. **Which pack is cheaper** — price per 100 g / 100 ml / piece, so a 5 kg pack at ₹520 beats a 1 kg pack at ₹120.
2. **A GST bill** — taxable value, CGST + SGST inside the state, IGST across states, and "prices already include GST" mode.
3. **A consumer tip** — one line, always available offline; the optional AI version makes it sharper.

Everything is calculated in the browser. No database, no cookies, nothing leaves the page unless you press *Ask for a sharper tip*.

## Files

```
index.html      the page
styles.css      design (light, receipt-like)
app.js          UI: table, comparison, receipt, AI button
calc.js         all the maths — no DOM, tested in node
api/tip.js      ONE serverless function for the optional AI tip (Vercel picks it up automatically)
test/calc.test.js
```

## Run it locally

Just open `index.html` in a browser. That is the whole app; the AI button will say the AI is not set up, and the built-in tip is used instead.

To run the API function too, use Vercel's local server:

```bash
npm i -g vercel
cd shopsmart
vercel dev
```

## Put it on Vercel (no account cost, no waitlist)

**Route A — from GitHub (recommended, keeps the AI function)**

1. Push this folder to a GitHub repo.
2. vercel.com → Add New → Project → import that repo.
3. Framework preset: **Other**. Build command: leave empty. Output directory: leave empty (it serves the root).
4. Deploy. Done — `https://<your-project>.vercel.app`.

**Route B — from your terminal**

```bash
npm i -g vercel
cd shopsmart
vercel        # first deploy, follow the prompts
vercel --prod # live link
```

No environment variable is needed for the site to work. Without a key the AI button falls back to the built-in tip, so the demo never breaks in front of a teacher.

## Turning the AI tip on (optional, one small call per press)

Vercel → your project → Settings → Environment Variables:

| Name | Value |
| --- | --- |
| `GROQ_API_KEY` | your Groq key |
| `AI_MODEL` | optional, default `llama-3.3-70b-versatile` |

Redeploy once after adding it. If your key is for a different OpenAI-compatible gateway, set `AI_BASE_URL` (and `AI_API_KEY` instead of `GROQ_API_KEY`) and it will use that.

The function sends one short message (max ~120 tokens) and returns two sentences. If the model id is retired it tries the next one in `MODEL_CHAIN`, and if nothing answers the page quietly falls back to the built-in tip. Nothing from your basket is stored.

## Tests

```bash
node test/calc.test.js     # 11 checks: unit prices, GST maths, rounding
```

## What to say when you present it

- **Objective:** help a shopper compare packs and understand what GST does to a bill.
- **Commerce ideas shown:** unit price vs pack price (the big-pack trap), GST as a tax on value added, CGST/SGST for intra-state vs IGST for inter-state, MRP vs selling price.
- **One thing to demo:** press **Load an example**, then change the rice from 5 kg to 2 kg and watch the "best value" badge move and the tip change.
- **One limitation to mention:** rates are the standard GST slabs; a real invoice also has HSN codes, invoice numbers and the seller's GSTIN. That is deliberate — this is a calculator, not billing software.
