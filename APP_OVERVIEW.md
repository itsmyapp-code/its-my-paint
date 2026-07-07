# itsmypaint — Application & Architecture Overview

`itsmypaint` is a high-performance Progressive Web App (PWA) tailored specifically for professional painters, decorators, and contractors. It serves as a digital specification book, enabling decorators to track, document, and share exact paint formulations, brands, finishes, and application notes for various clients and sites.

---

## 📖 Table of Contents
1. [Core Features & Value Proposition](#-core-features--value-proposition)
2. [Technical Architecture Stack](#-technical-architecture-stack)
3. [Data Models & Schema](#-data-models--schema)
4. [Key Directory & File Structure](#-key-directory--file-structure)
5. [Core User Workflows](#-core-user-workflows)
6. [Security Rules & Policies](#-security-rules--policies)
7. [Getting Started & Local Development](#-getting-started--local-development)

---

## 🌟 Core Features & Value Proposition

### 1. Paint Specification Logger
Allows decorators to record detailed paint records per property surface. Each paint entry captures:
- **Area / Location**: (e.g., Kitchen, Bedroom 1, Hallway)
- **Surface (What)**: (e.g., Walls, Ceiling, Trim, Radiators)
- **Manufacturer & Brand**: Dropdown recommendations populated with top UK trade brands (e.g., Dulux Trade, Little Greene, Farrow & Ball, Crown Trade, F&B, Tikkurila).
- **Product Range**: (e.g., Diamond Matt, Estate Emulsion, Scuff-X)
- **Colour Name & Code**: The name of the color along with an optional Hex code (via color picker or manual input).
- **Finish / Sheen**: (e.g., Matt, Vinyl Matt, Eggshell, Satin, Gloss, Masonry)
- **Application Notes**: Surface preparation details, coat count, or custom recommendations.

### 2. Branding & Settings Configuration
Decorators can upload their business logo and fill out their professional details (business name, contact name, email, phone, website, and business address). This information is saved to their profile and automatically injected as a professional letterhead on all client-facing PDF reports.

### 3. Media & Camera Integration
Decorators can upload or capture real-time site photos from their mobile device's camera. 
- **WebP Auto-Compression**: Images are automatically converted to high-performance `.webp` format and resized (maximum width/height of 1920px at 80% quality) on the client side before upload. This minimizes mobile data usage and optimizes Firebase Storage quotas.

### 4. Technical PDF Report Generation
Generates print-ready, professional A4 PDF paint specification sheets for clients or team handovers.
- Uses `html2pdf.js` for client-side rendering.
- Features aggressive styling overrides to bypass rendering bugs with modern CSS color spaces (like `oklch` or `oklab`), ensuring consistent PDF outputs across different devices and browsers.

### 5. Paint Usage Inventory & Analytics
Aggregates paint usage across *all* of a decorator's active and archived projects.
- Grouped by paint manufacturer and color name.
- Highlights how many projects have used a specific color.
- Allows downloading or printing a single paint color's usage history or the entire cross-project inventory.

### 6. CSV Data Portability (Advanced Tools)
Enables bulk import/export capabilities restricted to designated administrators/developers.
- **Export**: Downloads all jobs and specifications into a CSV spreadsheet.
- **Import**: Parses standard trade CSV files and populates Firebase database entries in bulk.

---

## 🛠️ Technical Architecture Stack

```mermaid
graph TD
    Client[Browser / Mobile PWA Client] -->|React 19 / Next.js 16 / TypeScript| Frontend[Tailwind CSS v4 Layouts]
    Client -->|Firebase SDK Authentication| Auth[Firebase Auth]
    Client -->|Upload WebP Compressed Images| Storage[Firebase Storage]
    Client -->|JSON Queries & Updates| DB[(Cloud Firestore)]
    Client -->|PDF Exports| HTML2PDF[html2pdf.js / html2canvas]
```

### 1. Frontend
- **Framework**: Next.js 16 (App Router) & React 19.
- **Styling**: Tailwind CSS v4 with dark/light variables and modern container-query utilities.
- **Language**: TypeScript (strict type interfaces).
- **PWA Capabilities**: Powered by `@ducanh2912/next-pwa` with custom manifest and service worker config, making the app fully installable on iOS and Android.

### 2. Backend (Serverless)
- **Database**: Cloud Firestore (NoSQL Document Store).
- **Storage**: Firebase Storage (Object Storage for user logos and job photos).
- **Authentication**: Firebase Authentication (Email/Password sign-ins).

---

## 🗄️ Data Models & Schema

The data structure is defined in `src/lib/models.ts` and contains three key entities:

### 1. PaintSpec (Paint Specification)
Represents a single paint formula applied to a specific surface.
```typescript
export interface PaintSpec {
  id?: string;
  area: string;          // e.g., Kitchen, Bedroom 1, Hallway
  what: string;          // e.g., Walls, Ceiling, Trim
  manufacturer: string;  // e.g., Dulux Trade, Little Greene
  range?: string;        // e.g., Diamond Matt, Heritage
  colourName: string;    // e.g., Pale Lime
  colourCode?: string;   // Hex color code (e.g., #d8e2dc)
  finish: string;        // e.g., Matt, Eggshell, Satin, Gloss
  notes?: string;        // Special instructions
}
```

### 2. Job (Project Record)
Represents a property project containing client details, project dates, and a collection of paint specifications.
```typescript
export interface Job {
  id?: string;
  userId?: string;              // Owner's Firebase Authentication UID
  name: string;                 // Property name/address
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  startDate: Date | string;
  dueDate?: Date | string;
  status: 'active' | 'completed' | 'pending' | 'archive';
  paintSpecs: PaintSpec[];
  imageUrls?: string[];         // Array of uploaded site photo URLs
  completedImageUrl?: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}
```

### 3. DecoratorSettings (User Profile Branding)
Stores the professional profile and business layout configuration.
```typescript
export interface DecoratorSettings {
  id?: string;
  userId: string;         // Unique user mapping
  businessName: string;
  contactName: string;
  email: string;
  phone?: string;
  website?: string;
  logoUrl?: string;       // Public URL of the uploaded logo image
  address?: string;
  updatedAt: Date | string;
}
```

---

## 📂 Key Directory & File Structure

```text
its-my-paint/
├── public/                     # Static assets & PWA files
│   ├── manifest.json           # PWA metadata configuration
│   ├── sw.js                   # Service worker scripts
│   └── its-my-paint.png        # Brand application icon
├── src/
│   ├── app/                    # Next.js App Router folders
│   │   ├── accessibility/      # Accessibility policy page
│   │   ├── cookies/            # Cookie disclosure details
│   │   ├── developer/          # CSV import/export page
│   │   ├── help/               # Support and documentation page
│   │   ├── inventory/          # Inventory aggregated view
│   │   ├── login/              # Email/Password authentication
│   │   ├── report/             # Print-view page & PDF trigger page
│   │   │   └── [id]/           # Job-specific PDF report engine
│   │   ├── settings/           # Profile settings & logo editor
│   │   ├── globals.css         # Custom Tailwind v4 styling base
│   │   ├── layout.tsx          # App container & AuthProvider wrapper
│   │   └── page.tsx            # Main Job Dashboard & search engine
│   ├── components/             # Reusable React components
│   │   ├── CookieBanner.tsx    # GDPR-compliance banner
│   │   └── JobModal.tsx        # Interactive spec add/edit sheet
│   ├── contexts/
│   │   └── AuthContext.tsx     # Firebase user session provider
│   └── lib/                    # Configuration and utilities
│       ├── constants.ts        # Pre-set paint brands & ranges
│       ├── csv.ts              # Data parser for CSV imports/exports
│       ├── firebase.ts         # Firebase App initialization
│       ├── firestore.ts        # Firestore CRUD database methods
│       ├── models.ts           # Type interfaces
│       └── storage.ts          # Client WebP converter & file uploads
```

---

## 🔄 Core User Workflows

### 1. Authentication & Account Creation
- Users visit `/login` where they can toggle between **Sign In** and **Sign Up**.
- Authentication handles security via Firebase Email/Password Auth.
- Session persistence is broadcast via the `AuthContext` provider.

### 2. Decorator Branding Setup
- On the `/settings` screen, users configure their identity: business details and contact numbers.
- Clicking the logo box opens the camera/file upload dialog.
- The logo is processed by the browser, shrunk, converted to `.webp` format, uploaded to `/users/{userId}/logo.webp` in Firebase Storage, and standard details are saved in the `decoratorSettings` Firestore collection.

### 3. Creating & Editing Paint Specs
- Clicking **NEW JOB** on the dashboard opens `JobModal.tsx`.
- Users fill in the project title, client name, and due date.
- Multiple paint spec cards can be added dynamically. As manufacturers are typed, pre-sets offer matching ranges.
- Hex values are chosen via color sliders, displaying instant visual previews in the app.
- **Uploading photos**: Selecting camera or file upload compresses the files to `.webp` before pushing them to `/jobs/{jobId}/img_{timestamp}.webp`.

### 4. Running and Printing Inventory Reports
- Navigating to `/inventory` shows an aggregated breakdown of all paints used across all jobs.
- Users can filter by color name, range, or manufacturer.
- Selecting a specific color displays its usage history (which properties got that specific paint).
- Selecting **PRINT ALL** or printing an individual paint compiles standard print-ready layouts, applying light styling configurations that avoid rendering anomalies.

---

## 🔒 Security Rules & Policies

### Firestore Rules (`firestore.rules`)
Firestore uses basic rules ensuring data cannot be altered by malicious entities. Note: In the sandbox, standard developmental rules allow open reading and writing until expiry date, but functions are written to isolate queries by `userId`.
```javascript
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.time < timestamp.date(2026, 6, 9);
    }
  }
}
```

### Firebase Storage Rules (`storage.rules`)
Ensures file storage read/write requests are restricted exclusively to authorized accounts:
```javascript
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

---

## 🚀 Getting Started & Local Development

### 1. Clone & Install Dependencies
Ensure you have Node.js 18+ installed on your computer.
```bash
# Install NPM packages
npm install
```

### 2. Configure Environment Variables
Create a `.env.local` file in the root directory and supply your Firebase credentials:
```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_auth_domain
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_storage_bucket
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
```

### 3. Spin Up Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the web application.
