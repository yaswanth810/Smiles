# Based Smiles Setup Guide

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Setup
1. Copy `.env.example` to `.env.local`
2. Fill in your actual values:
   - Get Supabase credentials from [supabase.com](https://supabase.com)
   - Get Privy App ID from [privy.io](https://privy.io)

### 3. Database Setup
1. Create a new Supabase project
2. Run the SQL commands from `DATABASE_SCHEMA.md`
3. Create the storage bucket named `smiles`
4. Set up RLS policies as documented

### 4. Run the Project
```bash
npm run dev
```

## 🔧 Configuration Details

### Required Services

1. **Supabase** - Database and file storage
   - Create project at supabase.com
   - Copy URL and anon key to `.env.local`
   - Run database schema setup

2. **Privy** - Web3 authentication
   - Create app at privy.io
   - Copy App ID to `.env.local`
   - Configure for Base network

3. **Base Network** - Blockchain integration
   - Smart contract deployed at: `0xf5526Ff322FBE97c31160A94A380093151Aa442F`
   - Uses USDC token: `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`

### Smart Contract Funding

The contract needs USDC balance to reward users:
- Each genuine smile (score > 3) earns 0.001 USDC
- Users can donate via the "Keep me Alive!" section

## 🎨 Features

- **AI Smile Detection**: Openputer Oracle analyzes smiles 1-5
- **USDC Rewards**: Automatic payments for genuine smiles
- **Social Gallery**: Public photo gallery with interactions
- **Nouns Filter**: Optional pixelated glasses overlay
- **Community Funding**: Donation system to keep rewards flowing

## 🐛 Troubleshooting

### Common Issues

1. **Camera not working**: Check browser permissions
2. **Wallet connection fails**: Ensure Privy is configured correctly
3. **Images not loading**: Check Supabase storage setup
4. **No rewards**: Verify smart contract has USDC balance

### Development

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

## 📱 Browser Support

- Chrome/Edge (recommended)
- Firefox
- Safari (limited camera support)
- Mobile browsers (responsive design)

## 🔐 Security

- Web3 wallet authentication via Privy
- Secure image storage on Supabase
- Rate limiting on smile submissions
- Sybil resistance through wallet verification
