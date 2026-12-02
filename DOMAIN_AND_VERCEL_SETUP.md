# OneCampusOS — Domain, Wildcard Subdomain & Automatic Vercel Provisioning Guide

This guide walks you step-by-step through:
1. Using **`onecampusos.useoneid.com`** (from your existing `useoneid.com` domain) as your temporary root domain for OneCampusOS — **without affecting your `useoneid.com` Vercel project**.
2. Setting up **wildcard subdomains** (`*.onecampusos.useoneid.com`) once so every new school works automatically with HTTPS.
3. Enabling **100% automatic Vercel Custom Domain provisioning** so you never have to log into Vercel manually to add or remove a school's own custom domain (e.g. `portal.bethsaida.edu.ng`).
4. **Zero-downtime transition** to **`onecampusos.com`** when you buy your permanent domain before/after going live.

---

## Architecture Overview

| URL Pattern | Purpose | How SSL & Routing Work |
|---|---|---|
| `hq.onecampusos.useoneid.com` | **OneCampusOS HQ Control Plane** | Detected automatically because hostname starts with `hq.` |
| `bethsaida.onecampusos.useoneid.com` | **School Subdomain Portal** | Covered automatically by wildcard `*.onecampusos.useoneid.com` |
| `portal.bethsaida.edu.ng` | **School's Own Custom Domain** | Auto-registered on Vercel by `hq-control` Edge Function via Vercel API |

---

## Part 1: Connect `onecampusos.useoneid.com` to Your OneCampusOS Vercel Project

> **Important:** Do **NOT** add `onecampusos.useoneid.com` to your `useoneid.com` Vercel project. Add it to your **OneCampusOS (`BECONTECH`) Vercel project**.

### Step 1.1 — Add Domains in Your OneCampusOS Vercel Project
1. Go to [vercel.com](https://vercel.com) and open your **OneCampusOS** project.
2. Click **Settings** → **Domains**.
3. Add these **two** entries one by one:
   - `onecampusos.useoneid.com`
   - `*.onecampusos.useoneid.com`

### Step 1.2 — DNS Configuration for `useoneid.com`
- **If `useoneid.com` uses Vercel Nameservers (Vercel DNS — Recommended):**
  - Vercel automatically creates the DNS records and issues a **wildcard SSL certificate** for `*.onecampusos.useoneid.com`.
  - Both `hq.onecampusos.useoneid.com` and any school subdomain (`bethsaida.onecampusos.useoneid.com`, `faith-poly.onecampusos.useoneid.com`, etc.) will go live with HTTPS automatically within 1–5 minutes.
- **If `useoneid.com` uses external DNS (Cloudflare, Namecheap, GoDaddy, etc.):**
  - Add a **CNAME** record: `onecampusos` → `cname.vercel-dns.com`
  - Add a **CNAME** record: `*.onecampusos` → `cname.vercel-dns.com`
  - *(Note: Vercel requires **Vercel DNS** nameservers to auto-issue wildcard SSL certificates. If you use Cloudflare/Namecheap DNS and want wildcard SSL without switching nameservers, Vercel will show a `TXT` verification record, or you can move `useoneid.com` nameservers to Vercel DNS.)*

### Step 1.3 — Update Supabase Auth Redirect URLs
1. Open [Supabase Dashboard](https://supabase.com/dashboard/project/fkurdkmokuvifgzrdlvm) → **Authentication** → **URL Configuration**.
2. Under **Redirect URLs**, add:
   - `https://hq.onecampusos.useoneid.com/**`
   - `https://*.onecampusos.useoneid.com/**`
   - `https://onecampusos.useoneid.com/**`
3. Click **Save**.

---

## Part 2: Enable 100% Automatic Vercel Custom Domains for Schools

Our `hq-control` Edge Function is already wired to Vercel's official Domains API:
- Adding/editing a school's Custom Domain in HQ **Domains & Features** automatically attaches it to Vercel.
- Clicking **Verify DNS** in HQ triggers Vercel verification & SSL issuance.
- Deleting a school in HQ automatically removes its custom domain from Vercel.

To activate this, you only need to add **2 secrets** (plus 1 optional Team ID) to Supabase Edge Function Secrets.

### Step 2.1 — Get Your `VERCEL_API_TOKEN`
1. Log into [vercel.com](https://vercel.com).
2. Click your **profile avatar** (top-right) → **Account Settings**.
3. In the left sidebar, click **Tokens**.
4. Click **Create**:
   - **Token Name:** `OneCampusOS HQ Domain Automation`
   - **Scope:** Select your personal account or the Team that owns the OneCampusOS project.
   - **Expiration:** `No Expiration` (or `1 Year`).
5. Click **Create Token** and **copy the token immediately** (you will only see it once).

### Step 2.2 — Get Your `VERCEL_PROJECT_ID`
1. Open your **OneCampusOS** project in Vercel.
2. Click **Settings** → **General**.
3. Scroll to **Project ID** (looks like `prj_xxxxxxxxxxxxxxxxxxxxxxxx`).
4. Click **Copy**.

### Step 2.3 — Get Your `VERCEL_TEAM_ID` (Only if your project is inside a Vercel Team)
- If your OneCampusOS project is under a **Personal / Hobby** account, **skip this**.
- If it is under a **Vercel Team**:
  1. Go to your **Team Settings** → **General**.
  2. Copy the **Team ID** (looks like `team_xxxxxxxxxxxxxxxxxxxxxxxx`).

### Step 2.4 — Add Secrets to Supabase Edge Functions
1. Open [Supabase Dashboard](https://supabase.com/dashboard/project/fkurdkmokuvifgzrdlvm/settings/functions) → **Edge Functions** → **Secrets** (or **Project Settings → Edge Functions**).
2. Add these secrets:
   - Key: `VERCEL_API_TOKEN` → Value: *(your token from Step 2.1)*
   - Key: `VERCEL_PROJECT_ID` → Value: *(your `prj_...` from Step 2.2)*
   - Key: `VERCEL_TEAM_ID` → Value: *(optional, only if using a Vercel Team)*
3. Click **Save**.

> **Done!** From this moment on, whenever you enter a custom domain in HQ **Domains & Features**, OneCampusOS automatically registers it on Vercel with zero manual steps.

---

## Part 3: Connecting a School's Custom Domain (e.g. `portal.bethsaida.edu.ng`)

1. In **OneCampusOS HQ**, open **Domains & Features → Custom Domains & DNS**.
2. Click **Configure** on the school, enter `portal.bethsaida.edu.ng`, and click **Save Domain**.
   - `hq-control` automatically registers `portal.bethsaida.edu.ng` on your Vercel project.
3. Send this one DNS instruction to the school's IT admin:
   - **Record Type:** `CNAME`
   - **Host / Name:** `portal` (or the subdomain they chose)
   - **Target / Value:** `cname.vercel-dns.com`
   - *(If they use a root domain like `bethsaida.edu.ng`, use an **A** record pointing to `76.76.21.21`.)*
4. Once they save the DNS record (usually 2–10 minutes), click **Verify DNS** in HQ.
5. Status flips to **Verified**, Vercel issues HTTPS automatically, and `https://portal.bethsaida.edu.ng` immediately loads that school's isolated portal!
6. *(Optional)* Add `https://portal.bethsaida.edu.ng/**` to Supabase **Authentication → URL Configuration → Redirect URLs** if they use password-reset email links.

---

## Part 4: Smooth Zero-Downtime Transition to `onecampusos.com` Later

When you eventually purchase **`onecampusos.com`**, migrating from `onecampusos.useoneid.com` is **100% seamless and requires ZERO database changes and ZERO disruption to schools' custom domains** (because schools' custom domains point to `cname.vercel-dns.com`, not to `onecampusos.useoneid.com`!).

### Exact Transition Checklist (Takes ~10 Minutes)

1. **Add `onecampusos.com` to Your OneCampusOS Vercel Project:**
   - Go to **OneCampusOS Vercel Project → Settings → Domains**.
   - Add:
     - `onecampusos.com`
     - `*.onecampusos.com`
   - Point `onecampusos.com`'s nameservers at your registrar to **Vercel DNS** (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`) so wildcard SSL for `*.onecampusos.com` activates automatically.
2. **Verify `hq.onecampusos.com` and `bethsaida.onecampusos.com` Load Over HTTPS:**
   - Because tenant resolution reads only the left-most subdomain (`bethsaida` → matches `tenant_settings.subdomain`), every existing school automatically works on `*.onecampusos.com` immediately with **zero database migration**.
   - `hq.onecampusos.com` automatically opens HQ because the hostname starts with `hq.`.
3. **Update Supabase Auth Redirect URLs:**
   - In **Supabase → Authentication → URL Configuration**, add:
     - `https://hq.onecampusos.com/**`
     - `https://*.onecampusos.com/**`
     - `https://onecampusos.com/**`
   - Set **Site URL** to `https://onecampusos.com`.
4. **Keep `onecampusos.useoneid.com` Active During Transition (or Redirect It):**
   - **Do not delete `onecampusos.useoneid.com` immediately.** Keep both domains attached to the Vercel project for 30 days so anyone with an old bookmark still lands cleanly.
   - Once all staff/students are using `onecampusos.com`, you can either set a Vercel **308 Permanent Redirect** from `onecampusos.useoneid.com` → `onecampusos.com` or remove `onecampusos.useoneid.com` from the OneCampusOS Vercel project.
5. **Update Paystack Webhook URL (if configured):**
   - If you configured Paystack webhooks directly to your Supabase Edge Function URL (`https://fkurdkmokuvifgzrdlvm.supabase.co/functions/v1/tenant-integrations`), **nothing needs to change at all!**
