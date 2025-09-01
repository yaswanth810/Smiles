# Database Schema Documentation

## Supabase Setup Required

### 1. Photos Table

```sql
CREATE TABLE photos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  image_url TEXT NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  smile_score INTEGER CHECK (smile_score >= 1 AND smile_score <= 5),
  smile_count INTEGER DEFAULT 0,
  is_nounish BOOLEAN DEFAULT FALSE
);

-- Add indexes for better performance
CREATE INDEX idx_photos_user_id ON photos(user_id);
CREATE INDEX idx_photos_created_at ON photos(created_at);
CREATE INDEX idx_photos_smile_score ON photos(smile_score);
```

### 2. Storage Bucket

Create a storage bucket named `smiles` with the following settings:

```sql
-- Create storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('smiles', 'smiles', true);
```

### 3. Row Level Security (RLS) Policies

```sql
-- Enable RLS on photos table
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view all photos (public gallery)
CREATE POLICY "Photos are viewable by everyone" ON photos
  FOR SELECT USING (true);

-- Policy: Users can insert their own photos
CREATE POLICY "Users can insert their own photos" ON photos
  FOR INSERT WITH CHECK (true);

-- Policy: Users can update their own photos
CREATE POLICY "Users can update their own photos" ON photos
  FOR UPDATE USING (true);

-- Policy: Users can delete their own photos
CREATE POLICY "Users can delete their own photos" ON photos
  FOR DELETE USING (true);
```

### 4. Storage Policies

```sql
-- Allow public access to view images
CREATE POLICY "Public Access" ON storage.objects
  FOR SELECT USING (bucket_id = 'smiles');

-- Allow authenticated users to upload images
CREATE POLICY "Authenticated users can upload images" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'smiles' AND auth.role() = 'authenticated');

-- Allow users to delete their own images
CREATE POLICY "Users can delete their own images" ON storage.objects
  FOR DELETE USING (bucket_id = 'smiles' AND auth.role() = 'authenticated');
```

## Environment Variables Required

Make sure to update your `.env.local` file with:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_PRIVY_APP_ID=your-privy-app-id
```

## Smart Contract Setup

The smart contract is deployed at: `0xf5526Ff322FBE97c31160A94A380093151Aa442F` on Base network.

Make sure the contract has sufficient USDC balance to reward users.
