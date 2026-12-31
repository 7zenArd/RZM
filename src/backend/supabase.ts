import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// RZM's Supabase project. The publishable key is public; database policies
// protect user data. Never put a secret or service-role key in the app.
const SUPABASE_URL = 'https://ybqkbvfaiwxnbbwsiges.supabase.co';
const SUPABASE_KEY = 'sb_publishable_uikvHE1hv4tcVxDVsYmeLQ_-lI3ZLqj';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage, // nhớ phiên đăng nhập trong máy
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce', // đăng nhập Google qua trình duyệt: server trả về mã, app đổi mã lấy phiên (an toàn hơn)
  },
});

// Chỉ tự gia hạn phiên đăng nhập khi app đang mở trên màn hình (đỡ tốn pin, đúng hướng dẫn của Supabase cho React Native)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
