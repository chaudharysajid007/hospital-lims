# 🧪 Hospital LIMS

A Laboratory Information System built with the MERN stack as a final project by a Medical Laboratory Technology student. It follows the real workflow of a diagnostic laboratory, from patient order to an approved, downloadable report.

> ⚠️ **Demo project.** Synthetic data only. Not validated for clinical use.

## 🌐 Live demo

- 💻 Frontend: https://hospital-lims-green.vercel.app
- ⚙️ API: https://chaudharyy-lims-api-288e3b177819.herokuapp.com/api/health

## 🔄 Workflow

```
Order → Batch Receiving → Work Queue → Result Workspace → Report (PDF)
      → Super Admin approval → Receptionist downloads the report
```

❌ If Super Admin rejects a report, every test in that order returns to the technician's Work Queue. After the technician corrects and finalizes the results, a new report version is generated and sent again.

## 👥 Roles

| Role | Can do |
|---|---|
| 🧾 **Receptionist** | Register patients, create orders, track orders, download approved reports |
| 🔬 **Technician** | Receive specimens (accept or reject with reason), process tests, enter and finalize results |
| 🛡️ **Super Admin** | Validate reports (approve or reject with reason), manage users |

## ✨ Features

- 🔐 JWT authentication with role-based access control
- 🆔 Patient registration and order IDs such as `2026-2511-01`
- 📥 Batch Receiving with accept or reject (reason required) and full history
- 📋 Work Queue with urgent-first sorting and per-technician test locking
- 🧬 Central Result Workspace with three adaptive forms:
  - 🔢 **Numeric** (CBC, LFT, RFT and more) with reference ranges, sex-specific ranges and automatic High/Low flags
  - 🦠 **Culture and sensitivity** with organism and antibiotic autocomplete, free-text "Other", and S/I/R
  - 📝 **Descriptive** (Blood Grouping, RA Qualitative) with fixed value lists
- 🔒 Result finalizing, locking and reopening with a recorded reason
- 📄 Automatic PDF report generation (PDFKit) with versioning, stored in MongoDB
- ✅ Super Admin validation with mandatory rejection reasons and decision history
- 🛑 Secure PDF access: receptionists get approved reports only
- 🔎 Track Order and Today Processed screens
- 🌗 Responsive dark and light interface

## 🛡️ Security

- bcrypt password hashing, JWT, server-side role checks
- Helmet headers, CORS limited to the frontend origin
- NoSQL injection protection (input sanitizer and strict login input types)
- Login rate limiting and safe error messages

## 🧰 Tech stack

- **Frontend:** React (Vite), React Router, Axios, hosted on Vercel
- **Backend:** Node.js, Express, hosted on Heroku
- **Database:** MongoDB Atlas with Mongoose
- **PDF:** PDFKit

## 📁 Project structure

```
hospital-lims/
├── server/   Express API (models, controllers, routes, middleware, services)
└── client/   React app (pages, components, context)
```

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
```

Load the catalog and ranges, create the first Super Admin, and start:

```bash
node src/seedCatalog.js
node src/seedCbc.js
node src/seedDescriptive.js
node src/seedParams1.js
node src/seedParams2.js
node src/seedParams3.js
node src/seed.js admin@example.com YourStrongPassword
npm run dev
```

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

## ⚠️ Known limitations

- Reference ranges are adult values only (no pediatric or pregnancy ranges)
- Count-based ID counters could collide if two orders are created at the same instant
- No database transactions, so a crash between two saves could leave records out of sync
- External lab modules, real-time updates and barcode images are not implemented
- Ranges must be verified against your own laboratory's SOP before any real use

## 👤 Author

Chaudhary Sajid Mansoor 🇵🇰