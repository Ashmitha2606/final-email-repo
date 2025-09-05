# Normal Human - AI-Powered Email Client

A minimalistic, AI-powered email client built with Next.js 14, featuring Gemini AI integration for intelligent email management.

## Features

- 🤖 **AI-Powered Email Assistant** - Chat with Gemini AI about your emails
- 🔍 **Smart Search** - Vector-based semantic search using Gemini embeddings
- 📧 **Multi-Account Support** - Connect multiple email accounts via Aurinko
- ⚡ **Real-time Sync** - Automatic email synchronization
- 🎨 **Modern UI** - Clean, responsive interface with dark/light mode
- ⌨️ **Keyboard Shortcuts** - Efficient navigation with shortcuts

## Tech Stack

- **Frontend**: Next.js 14, TypeScript, Tailwind CSS, Radix UI
- **Backend**: tRPC, Prisma, PostgreSQL
- **AI**: Google Gemini 2.0 Flash for chat and embeddings
- **Email**: Aurinko API for email synchronization
- **Auth**: Clerk for authentication
- **Search**: Orama with vector embeddings

## Prerequisites

Before running this application, you need:

1. **Node.js** (v18 or higher)
2. **Bun** (package manager)
3. **PostgreSQL** database
4. **API Keys**:
   - Google Gemini API key
   - Clerk authentication keys
   - Aurinko email API credentials (already configured)

## Setup Instructions

### 1. Clone and Install

```bash
git clone <your-repo-url>
cd normalhuman-main
bun install
```

### 2. Database Setup

Start PostgreSQL and create a database:

```bash
# Using the provided script
./start-database.sh

# Or manually create database
createdb normalhuman
```

### 3. Environment Variables

Update the `.env` file with your API keys:

```env
# Database
DATABASE_URL="postgresql://postgres:password@localhost:5432/normalhuman"

# Google Gemini AI (REQUIRED - Add your key)
GOOGLE_GENERATIVE_AI_API_KEY="your_gemini_api_key_here"

# Aurinko Email API (Already configured)
AURINKO_CLIENT_ID="27d17eddc2d5fc962d762af8c1239b0f"
AURINKO_CLIENT_SECRET="JRyekRRVLOJ_0K6YrfiokIzUAHro0YEasxvTDL8EgiHWqphiTUIQ-ZkJPDiQtBa00bsfu8F1vmGrMbyeb9PliA"

# Clerk Authentication (REQUIRED - Add your keys)
CLERK_SECRET_KEY="your_clerk_secret_key"
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="your_clerk_publishable_key"

# App URL
NEXT_PUBLIC_URL="http://localhost:3001"
```

### 4. Database Migration

```bash
bun run db:push
```

### 5. Start Development Server

```bash
bun run dev
```

The app will be available at `http://localhost:3001`

## Required API Keys

### 1. Google Gemini API Key
- Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
- Create a new API key
- Add it to your `.env` file as `GOOGLE_GENERATIVE_AI_API_KEY`

### 2. Clerk Authentication
- Sign up at [Clerk](https://clerk.com)
- Create a new application
- Get your keys from the dashboard:
  - `CLERK_SECRET_KEY` (from API Keys section)
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (from API Keys section)

### 3. Aurinko Email API
✅ **Already configured** - Your credentials are already set up in the `.env` file

## Usage

1. **Sign Up/Sign In** - Create an account using Clerk authentication
2. **Connect Email** - Add your email accounts via Aurinko integration
3. **AI Chat** - Ask questions about your emails using the AI assistant
4. **Search** - Use semantic search to find specific emails
5. **Manage** - Organize emails with inbox/done status

## Available Scripts

- `bun run dev` - Start development server
- `bun run build` - Build for production
- `bun run start` - Start production server
- `bun run db:push` - Push database schema changes
- `bun run db:studio` - Open Prisma Studio
- `bun run lint` - Run ESLint

## Features Removed

- ❌ Stripe payments (removed subscription model)
- ❌ OpenAI integration (replaced with Gemini)

## Architecture

```
├── src/
│   ├── app/                 # Next.js App Router
│   │   ├── api/            # API routes
│   │   ├── mail/           # Email interface
│   │   └── (auth)/         # Authentication pages
│   ├── components/         # Reusable UI components
│   ├── lib/               # Utility functions
│   │   ├── aurinko.ts     # Email API integration
│   │   ├── embeddings.ts  # Gemini embeddings
│   │   └── orama.ts       # Search engine
│   ├── server/            # tRPC server
│   └── trpc/              # tRPC client setup
├── prisma/                # Database schema
└── public/                # Static assets
```

## Troubleshooting

### Common Issues

1. **Database Connection Error**
   - Ensure PostgreSQL is running
   - Check DATABASE_URL in `.env`

2. **API Key Errors**
   - Verify all required API keys are set
   - Check key permissions and quotas

3. **Email Sync Issues**
   - Aurinko credentials are pre-configured
   - Check network connectivity

### Support

For issues or questions, please check the logs in the development console or create an issue in the repository.