# ProxyLedger — Setup Guide

A personal proxy attendance tracker for students.
Track who gave proxies to whom, balances between friends,
and subject-wise history — all in one place.

---

## Prerequisites

- Node.js 18 or higher
- A Google account
- A Firebase account (free)

---

## Step 1 — Clone or Download the Project

**Option A — Git:**
```bash
git clone https://github.com/YOUR_USERNAME/ProxyLedger.git
cd ProxyLedger
```

**Option B — ZIP:**
Download and extract the ZIP, then open the folder in your terminal.

---

## Step 2 — Install Dependencies

```bash
npm install
```

---

## Step 3 — Create a Firebase Project

1. Go to https://console.firebase.google.com
2. Click **"Add project"**
3. Enter a project name (e.g. "my-proxyledger")
4. Disable Google Analytics (not needed)
5. Click **Create project**

---

## Step 4 — Enable Google Authentication

1. In your Firebase project, go to **Build → Authentication**
2. Click **Get started**
3. Click **Google** from the provider list
4. Toggle **Enable**
5. Set your project support email
6. Click **Save**

---

## Step 5 — Create Firestore Database

1. Go to **Build → Firestore Database**
2. Click **Create database**
3. Select **Start in production mode**
4. Choose a region closest to you
5. Click **Enable**

---

## Step 6 — Set Firestore Security Rules

1. In Firestore, click the **Rules** tab
2. Replace everything with:
rules_version = '2';

service cloud.firestore {

match /databases/{database}/documents {

match /users/{userId}/{document=**} {

allow read, write: if

request.auth != null

&& request.auth.uid == userId

&& request.auth.token.email == "YOUR_GMAIL_HERE@gmail.com";

}

}

}

3. Replace `YOUR_GMAIL_HERE@gmail.com` with your actual Google email
4. Click **Publish**

> This ensures only YOU can access the data even if someone else
> finds the URL.

---

## Step 7 — Get Your Firebase Config Keys

1. In Firebase Console, click the **gear icon ⚙️** → **Project settings**
2. Scroll down to **Your apps**
3. Click the **</>** web icon to register a web app
4. Enter any nickname (e.g. "proxyledger-web")
5. Click **Register app**
6. Copy the config values shown

---

## Step 8 — Set Up Environment Variables

1. In the project root, copy `.env.example` to a new file called `.env`:

```bash
cp .env.example .env
```

2. Open `.env` and fill in your Firebase values:
VITE_FIREBASE_API_KEY=AIzaSy...

VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com

VITE_FIREBASE_PROJECT_ID=your-project-id

VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com

VITE_FIREBASE_MESSAGING_SENDER_ID=123456789

VITE_FIREBASE_APP_ID=1:123456789:web:abc123

---

## Step 9 — Run Locally

```bash
npm run dev
```

Open http://localhost:5173 in your browser.
Sign in with your Google account.
The app will create your profile automatically on first login.

---

## Step 10 — Deploy to Vercel (Recommended)

1. Push your project to a GitHub repository
2. Go to https://vercel.com and sign in with GitHub
3. Click **Add New Project** → import your repository
4. Before deploying, click **Environment Variables** and add all
   6 VITE_FIREBASE_* variables from your .env file
5. Click **Deploy**

After deployment, Vercel gives you a URL like
`your-app.vercel.app`. You need to whitelist it in Firebase:

1. Go to **Firebase Console → Authentication → Settings → Authorized domains**
2. Click **Add domain**
3. Add your Vercel URL (e.g. `your-app.vercel.app`)

---

## Step 11 — Install as Mobile App (PWA)

**Android (Chrome):**
- Open your Vercel URL in Chrome
- Tap the three-dot menu → "Add to Home Screen"

**iPhone (Safari):**
- Open your Vercel URL in Safari
- Tap the Share button → "Add to Home Screen"

The app opens fullscreen like a native app.

---

## Firestore Data Structure

All your data lives under `/users/{your-uid}/` in Firestore:
/users/{uid}/

profile/data        → name, email, darkMode, notificationsEnabled

friends/{id}        → name, avatarColor

subjects/{id}       → name, code

semesters/{id}      → name, isLocked, isArchived, order

semesterSubjects/{id} → semesterId, subjectId

transactions/{id}   → date, friend, subject, semester, type, notes

notifications/{id}  → text, time, read

---

## Tech Stack

| Layer      | Technology         |
|------------|--------------------|
| Frontend   | React 19 + TypeScript |
| Build      | Vite 8             |
| Routing    | React Router v7    |
| Auth       | Firebase Auth (Google) |
| Database   | Firebase Firestore |
| Charts     | Recharts           |
| Icons      | Lucide React       |
| PWA        | vite-plugin-pwa    |
| Hosting    | Vercel             |

---

## Common Issues

**"Failed to get document because the client is offline"**
→ Firestore database not created yet. Follow Step 5.

**"Permission denied" when reading/writing data**
→ Check your Firestore rules. Make sure your Gmail matches exactly.

**Sign-in popup closes but nothing happens**
→ Your Vercel URL is not in Firebase authorized domains. Follow Step 10.

**App shows blank page after deploy**
→ Environment variables not set in Vercel. Check Step 10.

---

## License

MIT — free to use, modify, and distribute.
