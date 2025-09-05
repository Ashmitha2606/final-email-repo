# Setup Guide - Normal Human Email Client

## ✅ What's Already Done

1. **Removed Stripe Integration** - All payment-related code has been removed
2. **Replaced OpenAI with Gemini** - All AI features now use Google Gemini 2.0 Flash
3. **Updated Dependencies** - Package.json updated with correct dependencies
4. **Aurinko Credentials** - Your email API credentials are already configured
5. **Environment Setup** - .env file created with your Aurinko credentials

## 🔑 Required API Keys (You Need These)

### 1. Google Gemini API Key ⚠️ REQUIRED
- **Where to get**: [Google AI Studio](https://aistudio.google.com/app/apikey)
- **Steps**:
  1. Go to Google AI Studio
  2. Click "Create API Key"
  3. Copy the key
  4. Add to `.env` file: `GOOGLE_GENERATIVE_AI_API_KEY="your_key_here"`

### 2. Clerk Authentication Keys ⚠️ REQUIRED
- **Where to get**: [Clerk Dashboard](https://clerk.com)
- **Steps**:
  1. Sign up/login to Clerk
  2. Create a new application
  3. Go to "API Keys" section
  4. Copy both keys:
     - `CLERK_SECRET_KEY="sk_test_..."`
     - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."`

### 3. Aurinko Email API ✅ ALREADY CONFIGURED
- **Client ID**: `27d17eddc2d5fc962d762af8c1239b0f`
- **Client Secret**: Already set in your .env file
- **Status**: ✅ Ready to use

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd normalhuman-main
bun install
```

### 2. Setup Database
```bash
# Start PostgreSQL with Docker
./start-database.sh

# Push database schema
bun run db:push
```

### 3. Add Your API Keys
Edit the `.env` file and add your keys:
```env
# Add your Gemini API key here
GOOGLE_GENERATIVE_AI_API_KEY="your_gemini_api_key_here"

# Add your Clerk keys here
CLERK_SECRET_KEY="your_clerk_secret_key"
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="your_clerk_publishable_key"
```

### 4. Start the App
```bash
bun run dev
```

Visit: `http://localhost:3001`

## 🔧 What Each API Does

| API | Purpose | Status |
|-----|---------|--------|
| **Gemini AI** | Chat with AI about emails, semantic search, embeddings | ⚠️ Need key |
| **Clerk** | User authentication, sign up/login | ⚠️ Need keys |
| **Aurinko** | Email synchronization, send/receive emails | ✅ Ready |
| **PostgreSQL** | Database for storing emails and user data | ✅ Ready |

## 📋 Features Available

✅ **Working Features** (once you add API keys):
- User authentication (Clerk)
- Email account connection (Aurinko)
- Email synchronization
- AI chat about emails (Gemini)
- Semantic search (Gemini embeddings)
- Email composition and replies
- Thread management
- Dark/light mode

❌ **Removed Features**:
- Stripe payments
- Subscription management
- Account limits based on subscription

## 🐛 Troubleshooting

### Common Issues:

1. **"Invalid API key" errors**
   - Make sure you've added all required API keys to `.env`
   - Restart the development server after adding keys

2. **Database connection errors**
   - Run `./start-database.sh` to start PostgreSQL
   - Run `bun run db:push` to create tables

3. **Email sync not working**
   - Aurinko credentials are already configured
   - Check if you can access the email connection page

4. **AI features not working**
   - Ensure `GOOGLE_GENERATIVE_AI_API_KEY` is set correctly
   - Check Gemini API quota and billing

## 📞 Next Steps

1. **Get your API keys** (Gemini + Clerk)
2. **Add them to .env file**
3. **Run the setup commands**
4. **Test the application**

The app should work perfectly once you add the two required API keys!