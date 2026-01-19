import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Explicitly load .env file
dotenv.config();

// Debug: Log environment variables
console.log('Environment Check:');
console.log('SUPABASE_URL:', process.env.SUPABASE_URL);
console.log('SUPABASE_ANON_KEY:', process.env.SUPABASE_ANON_KEY ? '✓ Present' : '✗ Missing');
console.log('JWT_SECRET:', process.env.JWT_SECRET ? '✓ Present' : '✗ Missing');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials!');
  console.error('Make sure your .env file exists in the backend directory');
  process.exit(1);
}

export const supabase = createClient(supabaseUrl, supabaseKey);