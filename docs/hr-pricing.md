# STUDLYF Hire: how recruiters pay, and what email costs us

Status: **proposal, built and switchable.** The numbers below are live defaults in the code
(`services/api/routes/hire_routes.py`, `pricing()`), and every one can be changed with an env var
without a deploy of new code. Nothing here charges anyone yet: no payment gateway is connected.

## 1. The model (same shape as binary.so)

binary.so charges by plan, not per seat: unlimited jobs, candidates and team members on every plan,
with paid tiers at $49 / $149 / $249 a month that unlock workflow features. For STUDLYF the thing that
costs us money and is worth paying for is **reaching builders**, so we meter that instead of features:

| | Free | Paid |
|---|---|---|
| Jobs, applicants, pipeline board, notes, ratings | Unlimited | Unlimited |
| Talent search with every filter | Unlimited | Unlimited |
| Email to candidates (one or a whole stage) | 100 / month (`HIRE_FREE_EMAILS`) | 1 credit each (`HIRE_EMAIL_COST`) |
| Talent reach-outs (invite a builder who hasn't applied) | 10 / month (`HIRE_FREE_REACH_OUTS`) | 10 credits each (`HIRE_REACH_OUT_COST`) |
| Team members | No per-seat pricing | No per-seat pricing |

Reaching out to the same builder twice is never charged twice. A failed email is refunded automatically.

**Credit packs** (never expire):

| Pack | Credits | Price | ≈ per credit | ≈ reach-outs | ≈ emails |
|---|---|---|---|---|---|
| Starter | 500 | ₹999 | ₹2.00 | 50 | 500 |
| Growth | 3,000 | ₹4,999 | ₹1.67 | 300 | 3,000 |
| Scale | 10,000 | ₹12,999 | ₹1.30 | 1,000 | 10,000 |

So a reach-out costs a recruiter about ₹13–20, and an extra email about ₹1.30–2.

## 2. What sending email costs us (checked 1 Dec 2026 on each provider's pricing page)

| Option | Price | Notes |
|---|---|---|
| **Resend** | Free: 3,000 emails/month (100/day). Pro: $20/month for 50,000. Scale: $90/month for 100,000. Extra: $0.90 per 1,000 | Has an **SMTP relay**, so it works with our current SMTP code by changing env vars only |
| Amazon SES | $0.10 per 1,000 outbound emails (more on some plans) | Cheapest at volume; needs an AWS account and production-access request |
| Gmail / Google Workspace SMTP (what `.env` uses today) | Included in the mailbox | Daily send caps (hundreds to ~2,000/day) and messages can get flagged at volume; fine for testing only |

At Resend Pro, one email costs us about **$0.0004 (≈ ₹0.04)**. Charging ₹1.30–2 per email and ₹13–20 per
reach-out leaves a wide margin even if most usage stays inside the free allowance.

## 3. contact@studlyf.in

Two separate things:

1. **Sending** (notifications, recruiter emails, credit requests): set `VERIFIED_DOMAIN_EMAIL=contact@studlyf.in`
   and point SMTP at the provider. With Resend: `SMTP_SERVER=smtp.resend.com`, `SMTP_PORT=465`,
   `SMTP_USER=resend`, `SMTP_PASSWORD=<Resend API key>`, after verifying the domain (SPF + DKIM DNS records).
2. **Receiving** (people replying to contact@): a mailbox. Zoho Mail has a free plan for one domain
   (up to 5 users, web access only) and Mail Lite at ₹59/user/month billed annually.

Set `SUPPORT_EMAIL=contact@studlyf.in` so credit-pack requests land there.

## 4. How buying credits works today

1. The recruiter clicks **Request Growth** (or another pack) on Billing.
2. STUDLYF emails `SUPPORT_EMAIL` with the org, pack and amount, and the request shows as
   "awaiting payment" on the recruiter's billing page.
3. Someone sends them a payment link (Razorpay payment link, UPI or invoice), and once it's paid a super
   admin calls `POST /api/v1/hire/admin/grant` with `{org_id, credits, request_id}`. The credits appear at once and
   the ledger records who granted them. `GET /api/v1/hire/admin/credit-requests` lists pending requests.

**Next step when you're ready:** connect Razorpay Checkout (the code already has `RAZORPAY_SECRET` in
`.env.example`) so step 3 happens automatically on a webhook.

## 5. Decisions for Sai

1. Are the free allowances right (100 emails, 10 reach-outs a month)?
2. Pack prices: ₹999 / ₹4,999 / ₹12,999?
3. Email provider: Resend (recommended: free to start, no code change) or SES?
4. Mailbox for contact@studlyf.in: Zoho free plan, or the existing provider for studlyf.in?
