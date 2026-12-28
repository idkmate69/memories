#!/usr/bin/env node
// One-time setup for Memories cloud mode.
//
//   1. Run supabase/schema.sql in the Supabase dashboard → SQL Editor.
//   2. Put SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env (never commit it).
//   3. node scripts/supabase-setup.mjs
//
// Creates (or repairs) the two auth accounts + profiles + default settings:
//   hozy_501 -> hozy_501@memories.local
//   6oo6il   -> 6oo6il@memories.local
// Passwords can be overridden with HOZY_PASSWORD / MALAK_PASSWORD (env or .env).
// Safe to re-run: existing profiles keep their nickname, avatar and password state.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    if (process.env[m[1]] !== undefined) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}

loadDotEnv(path.join(root, '.env'));

const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
if (!url || !serviceKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (set them in .env or the environment).');
  process.exit(1);
}

const DOMAIN = (process.env.MEMORIES_EMAIL_DOMAIN || 'memories.local').trim();
const DEFAULT_SETTINGS = {
  lang: 'ar',
  theme: 'light',
  chat: { bgColor: '', bubbleColor: '#0fb5d6', bgBlur: 35 },
  notifications: { message: true, media: true, gift: true, surprise: true, online: true, sound: true },
};

const ACCOUNTS = [
  {
    username: 'hozy_501',
    nickname: 'Hozy',
    avatar: '🌙',
    accent: '#0ea5e9',
    password: process.env.HOZY_PASSWORD || 'Hozy@Memories2026',
    passwordExplicit: !!process.env.HOZY_PASSWORD,
    mustChangePassword: false,
  },
  {
    username: '6oo6il',
    nickname: 'Malak',
    avatar: '🌸',
    accent: '#ec4899',
    password: process.env.MALAK_PASSWORD || 'Malak@2026',
    passwordExplicit: !!process.env.MALAK_PASSWORD,
    mustChangePassword: true,
  },
];

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function listAllUsers() {
  const all = [];
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const users = data?.users ?? [];
    all.push(...users);
    if (users.length < 200) break;
  }
  return all;
}

async function main() {
  const existing = await listAllUsers();
  for (const acc of ACCOUNTS) {
    const email = `${acc.username}@${DOMAIN}`;
    let user = existing.find((u) => (u.email || '').toLowerCase() === email);
    let created = false;
    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: acc.password,
        email_confirm: true,
        user_metadata: { username: acc.username, nickname: acc.nickname },
      });
      if (error) throw new Error(`createUser ${acc.username}: ${error.message}`);
      user = data.user;
      created = true;
    } else if (acc.passwordExplicit) {
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        password: acc.password,
        email_confirm: true,
      });
      if (error) throw new Error(`updateUser ${acc.username}: ${error.message}`);
    }

    const { data: profile, error: pErr } = await admin.from('profiles').select('id').eq('id', user.id).maybeSingle();
    if (pErr) throw new Error(`profiles select: ${pErr.message}`);
    if (!profile) {
      const { error } = await admin.from('profiles').insert({
        id: user.id,
        username: acc.username,
        nickname: acc.nickname,
        avatar: acc.avatar,
        accent: acc.accent,
        must_change_password: acc.mustChangePassword,
      });
      if (error) throw new Error(`profiles insert ${acc.username}: ${error.message}`);
    } else {
      // keep the member's own nickname / avatar / password state; only make sure the username is right.
      const { error } = await admin.from('profiles').update({ username: acc.username }).eq('id', user.id);
      if (error) throw new Error(`profiles update ${acc.username}: ${error.message}`);
    }

    const { data: settings, error: sErr } = await admin.from('user_settings').select('user_id').eq('user_id', user.id).maybeSingle();
    if (sErr) throw new Error(`settings select: ${sErr.message}`);
    if (!settings) {
      const { error } = await admin.from('user_settings').insert({ user_id: user.id, data: DEFAULT_SETTINGS });
      if (error) throw new Error(`settings insert ${acc.username}: ${error.message}`);
    }

    console.log(`${created ? 'created' : 'exists '} ${acc.username.padEnd(9)} -> ${email}  (profile: ${profile ? 'kept' : 'created'})`);
  }
  console.log('\nDone. Next: put VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY in .env, then `npm run build`.');
}

main().catch((err) => {
  console.error('Setup failed:', err.message || err);
  process.exit(1);
});
