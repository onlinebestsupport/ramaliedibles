# Ramali Edibles — Oil Ledger ERP & Storefront Architecture

> Last updated: 2026-12-27<br>
> Repository: `onlinebestsupport/ramaliedibles`<br>
> Deployment: Railway (`https://ramaliedibles.up.railway.app`)<br>
> Database: one Railway MySQL service (`mysql-volume` mounted at `/var/lib/mysql`)

---

## 1. Overview

Ramali Edibles is an **Edible Oil ERP + Public Client Storefront** built with:

- **Frontend:** React 19 + Vite + TypeScript + Wouter + shadcn/ui + Tailwind CSS
- **Backend:** Express + tRPC v11 + Drizzle ORM + MySQL (`mysql2`)
- **Auth:** Email/password (bcrypt) + JWT cookie sessions (Manus OAuth disabled)
- **Deploy:** Railway (web service `ramali_edibles` using `Dockerfile.railway` + official `MySQL` template), persistent database volume
- **Package manager:** pnpm 10.18.0 (Node 22)

Two user experiences share one deployment:
1. **Staff / Admin ERP** — inventory, purchases, production, sales, transport, payments, expenses, reports, settings, users.
2. **Public Storefront + Client Portal** — public catalog with 360° product viewer, client signup/login, client portal with visible products, stock and Order / Enquire.

---

## 2. Routing Map (`client/src/App.tsx`)

### Public (unauthenticated)
| Route | Component | Purpose |
|---|---|---|
| `/` | `LoginScreen` | Staff/Admin login |
| `/store` | `Storefront` | Public product catalog (image / 360° slider) |
| `/client-auth` | `ClientAuth` | Client signup + login |

### Client (`users.isClient = true`)
| Route | Component | Purpose |
|---|---|---|
| `/portal` | `ClientPortal` | Visible products, 360°, stock, Order / Enquire |
| `/store` | `Storefront` | Public storefront |
| other | Redirect → `/portal` | |

### Staff (`role` in `admin|accounts|stores|sales`)
Shell: `AppShell` + `Router()`.
| Route | Component | Module |
|---|---|---|
| `/`, `/dashboard` | `Dashboard` | dashboard |
| `/products` | `Products` | products |
| `/inventory` | `Inventory` | inventory |
| `/suppliers` | `Suppliers` | suppliers |
| `/customers` | `Customers` | customers |
| `/purchases/*` | Purchases modules | purchases |
| `/production/*` | Production modules | production |
| `/sales/quotations|orders|invoices/*` | Sales modules | sales |
| `/transport/*` | Transport / Challan | transport |
| `/payments` | Payments | payments |
| `/expenses` | Expenses | expenses |
| `/reports` | Reports | reports |
| `/settings` | Settings | settings |
| `/users` | Users & roles | users |
| `/notifications` | Notifications | dashboard |
| `/404` fallback | `NotFound` | — |

Access guard: `Access` checks `can(user.role, module, "read")` from `shared/erp.ts`.

---

## 3. Repository Structure
