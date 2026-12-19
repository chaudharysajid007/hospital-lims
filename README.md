# 🧪 Hospital LIMS

A Laboratory Information System built with the MERN stack as a final project by a Medical Laboratory Technology student. It follows the real workflow of a diagnostic laboratory, from patient order to an approved, downloadable report.

> ⚠️ **Demo project.** Synthetic data only. Not validated for clinical use.

## 🌐 Live demo

- 💻 Frontend: https://hospital-lims-green.vercel.app
- ⚙️ API: https://chaudharyy-lims-api-288e3b177819.herokuapp.com/api/health

## 🔄 Workflow

```
New Order → Batch Receiving → Work Queue → Result Workspace → Finalize
          → Report (PDF) sent automatically → Super Admin approval
          → Receptionist downloads the report
```

1. 🧾 The receptionist registers the patient (or finds an existing one) and creates an order with one or more tests, routine or urgent.
2. 📥 A technician loads the order in Batch Receiving and accepts or rejects each sample. A rejection needs a reason, and a rejected sample can be accepted later when a new sample arrives.
3. 📋 Received tests appear in the Work Queue, urgent first. Opening a test locks it to that technician.
4. 🧬 The technician enters results in the Result Workspace, saves drafts, and finalizes.
5. 📄 When the last test of an order is finalized, the report is created and sent to the Super Admin automatically (a technician can also send it from the Reports page).
6. ✅ The Super Admin approves or rejects the report. Only an approved report can be downloaded by the receptionist.

❌ If the Super Admin rejects a report, every test in that order goes back to the technician who did it, as an open test in their Work Queue. If that technician has been blocked or removed, the test goes back to the queue for anyone to pick up. After the results are corrected and finalized, a new report version is created and sent again automatically.

📝 An approved report can still be **amended** by the Super Admin with a reason. The tests go back to the technician in the same way, and the new version is printed as an "AMENDED REPORT" that names the version it replaces.

## 👥 Roles

| Role | Can do |
|---|---|
| 🧾 **Receptionist** | Register patients, create orders, track orders, see Today Processed, download approved reports |
| 🔬 **Technician** | Receive samples (accept or reject with reason), open and process tests, enter and finalize results, send a report, see rejected reports |
| 🛡️ **Super Admin** | Everything above, plus approve, reject or amend reports, hand a test over to another technician, and manage users |
| 👑 **Owner** | The first Super Admin ever created (with `seed.js`). Only the owner can create other Super Admins, block, unblock or reset their passwords, and remove users. Nobody can block the owner or reset the owner's password |

## ✨ Features

- 🔐 JWT authentication with role-based access control on every route
- 🆔 Patient IDs like `PT-000001` and order IDs like `2026-2511-01` (year, day and month, then a number that restarts every day, Pakistan time)
- 👶 Patient age in years, or in months or days for babies; age on the order date is used for ranges and the report
- 🛑 Double-tap protection: registering the same patient twice within seconds returns the first record
- 📥 Batch Receiving with accept or reject per test (reason required) and full receiving history
- 📋 Work Queue with urgent-first sorting, department filter and per-technician test locking
- 🗂️ Result Workspace list with Pending, Processing and Completed tabs, search and department filter
- 🧬 Central Result Workspace with four adaptive forms:
  - 🔢 **Numeric** (CBC, LFT, RFT, lipid profile, hormones, tumor markers and more) with reference ranges, male and female ranges, child ranges by age, and automatic High/Low flags
  - 🚨 **Critical values** for common tests (potassium, sodium, glucose, Hb, platelets and more) shown as CRITICAL LOW or CRITICAL HIGH on screen and on the report
  - 🦠 **Culture and sensitivity** with organism and antibiotic autocomplete, free-text "Other", and S/I/R
  - 📝 **Descriptive** (Blood Grouping, HBsAg, Anti-HCV, HIV, Dengue, Typhidot, pregnancy test and more) with fixed answer lists; answers like Reactive or Positive show in red
  - 🧫 **Mixed** (Urine, Stool and Semen routine examination) with numbers, picks from a list and short text in sections like Physical, Chemical and Microscopic
- ⚧️ Patients with gender "other" get a combined range on sex-specific tests, flagged only when the value is outside both
- ⏭️ Partial finalize: empty parameters can be finalized as "Not done" after a confirmation
- 💾 Unsaved values are kept in the browser tab if the login runs out, and come back after logging in again
- 🤝 Safe teamwork: if two people edit the same result, the second save is refused and the latest values are shown
- 🔒 Result finalizing and locking; reopening needs a recorded reason, and once a report exists it is allowed only after the report is rejected
- 🔁 Super Admin can hand a test in progress to another active technician, with a reason and a work history
- 🚫 Blocking or removing a technician sends their open tests back to the queue automatically
- 📄 PDF reports (PDFKit) with versioning. The data for each version is frozen in MongoDB when it is made, and the PDF is drawn from it on download, so later edits never change an old version
- 🖋️ Report layout with lab header and logo, colored High, Low and Critical rows, "Not done" lines, signature, approval date and page numbers
- ✅ Super Admin validation with mandatory rejection and amendment reasons and a full decision history
- 🛑 Secure PDF access: receptionists get approved reports only, and every download is logged
- 🧪 74 ready-made tests in the catalog, loaded with seed scripts
- 🔎 Track Order by order ID, patient ID, name or phone, with order status and report status
- 📅 Today Processed: tests finalized on any chosen date, with search and department filter, including ones later sent back
- 👥 User management: create users, block and unblock, change passwords, remove users (they stay in old history but can never log in)
- 🌗 Responsive dark and light interface

## 🛡️ Security

- bcrypt password hashing, JWT, server-side role checks
- A blocked, removed or password-changed user is logged out on the next request, even with an old token
- A Super Admin changing their own password must enter the current one
- Login answers take the same time for unknown emails, so registered emails cannot be guessed
- Helmet headers, CORS limited to the frontend origin, and security headers with a Content Security Policy on the Vercel frontend
- NoSQL injection protection (input sanitizer and strict input types) and server-side checks on every field
- Rate limiting: failed logins per account and per network, and a general limit per logged-in user (so a whole lab can share one internet address)
- Login stored per browser tab (sessionStorage), and safe error messages
- Atomic database updates so two people cannot receive, open, finalize or approve the same thing at once

## 🧰 Tech stack

- **Frontend:** React 19 (Vite), React Router, Axios, hosted on Vercel
- **Backend:** Node.js 20+, Express 5, hosted on Heroku
- **Database:** MongoDB Atlas with Mongoose
- **PDF:** PDFKit
- **Security:** bcryptjs, jsonwebtoken, Helmet, express-rate-limit

## 📁 Project structure

```
hospital-lims/
├── package.json   Heroku build and start scripts (runs the server)
├── Procfile
├── server/        Express API
│   └── src/
│       ├── config/       database, lab details, critical limits, child ranges
│       ├── models/       User, Patient, Order, OrderTest, Result, Report, TestCatalog, ...
│       ├── controllers/  auth, users, patients, orders, receiving, queue, results, reports, ...
│       ├── routes/       one file per /api route group
│       ├── middleware/   auth, sanitizer, rate limits
│       ├── services/     report creation and PDF drawing
│       ├── utils/        ID counters, age, ranges, flags, hand-back helpers
│       └── seed*.js      catalog and first Super Admin scripts
└── client/        React app
    ├── vercel.json       page routing and security headers
    └── src/
        ├── pages/        New Order, Track Order, Batch Receiving, Work Queue,
        │                 Result Workspace, Today Processed, Reports, Users, Login
        ├── components/   layout, status badge, autocomplete
        ├── context/      login and dialogs
        └── api/          Axios setup
```

### 🔌 API routes (all under `/api`)

| Route | Used for |
|---|---|
| `GET /health` | Server check |
| `/auth` | Log in, current user |
| `/users` | Users screen (Super Admin) |
| `/patients` | Register and search patients |
| `/catalog` | Test list, organism and antibiotic search |
| `/orders` | Create and view orders |
| `/receiving` | Accept or reject samples |
| `/queue` | Work Queue, workspace list, open and hand over tests |
| `/results` | Save drafts, finalize and reopen results |
| `/processed` | Today Processed |
| `/track` | Track Order |
| `/reports` | Create, approve, reject, amend and download reports |

## 🚀 Getting started

### Requirements
Node.js 20+ and a MongoDB database (Atlas free tier works).

### 1. Backend

```bash
cd server
npm install
```

Create `server/.env`:

```
PORT=5000
NODE_ENV=development
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=a_long_random_string
JWT_EXPIRES_IN=8h
CLIENT_URL=http://localhost:5173

# Optional: requests allowed per 15 minutes (defaults shown)
RATE_LIMIT_USER_MAX=1000
RATE_LIMIT_IP_MAX=300
```

Load the catalog and ranges, create the first Super Admin (this account becomes the owner), and start:

```bash
node src/seedCatalog.js
node src/seedCbc.js
node src/seedDescriptive.js
node src/seedParams1.js
node src/seedParams2.js
node src/seedParams3.js
node src/seedRound1.js
node src/seedRound2.js
node src/seed.js admin@example.com YourStrongPassword
npm run dev
```

`seedRound1.js` adds 48 common tests and `seedRound2.js` adds urine, stool and semen routine examination. Running them again only adds missing tests; add `--update` to rewrite their ranges and answer lists from the file.

### 2. Frontend

```bash
cd client
npm install
```

Create `client/.env`:

```
VITE_API_URL=http://localhost:5000/api
```

```bash
npm run dev
```

Open `http://localhost:5173`.

### 3. Helpful server scripts

Run these from the `server` folder:

```bash
node src/resetOwner.js NewStrongPassword   # owner locked out: new password and unblock
node src/deleteUser.js user@example.com     # shows what would happen; add --yes to delete
```

Critical limits are in `server/src/config/critical.js` and child ranges in `server/src/config/ageRanges.js`. A change there applies only to results saved after it; old reports stay as they were.

## ⚠️ Known limitations

- Child ranges cover 12 common parameters only; there are no pregnancy ranges
- No database transactions, so a crash between two saves could leave records out of sync
- Technicians and receptionists cannot change their own password; a Super Admin sets it for them
- Lab name, address and signer are set in code (`server/src/config/lab.js`), not from a settings screen
- External lab modules, real-time updates and barcode images are not implemented
- Ranges and critical limits must be verified against your own laboratory's SOP before any real use

## 👤 Author

Chaudhary Sajid Mansoor 🇵🇰
