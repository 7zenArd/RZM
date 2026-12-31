// Generate the SQL used to initialize a new, empty RZM Supabase project.
// Run the output once in its SQL editor, then configure Auth and Edge Functions.
const fs = require('fs');
const path = require('path');

const migrations = [
  '001_init.sql', '002_google_username.sql', '003_profile_sync.sql',
  '004_community.sql', '005_name_tag.sql', '006_reposts_shared.sql',
  '007_trending.sql', '008_library_backup.sql', '009_shared_playlists_grant.sql', '012_scale.sql',
  '017_profile_presence.sql', '022_user_about.sql', '023_friend_code.sql',
  '024_service_role_profiles.sql', '026_library_backup_limit.sql',
  '027_username_login_rate_limit.sql', '028_backup_upload_opt_out.sql', '029_backup_paused.sql', '030_backup_safe_write.sql',
];

const root = path.join(__dirname, '..', 'supabase');
const body = migrations.map((name) => `\n-- ${name}\n${fs.readFileSync(path.join(root, name), 'utf8')}`).join('\n');
process.stdout.write(`begin;\nalter default privileges in schema public revoke all on tables from anon, authenticated;\n${body}\ncommit;\n`);
