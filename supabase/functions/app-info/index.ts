// Public app information for the RZM OAuth consent screen.
const contact = 'rmz861114@gmail.com';

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | RZM</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:48rem;margin:4rem auto;padding:0 1.25rem;color:#eae7f5;background:#111019}h1,h2{line-height:1.2}a{color:#c9baff}footer{margin-top:3rem;color:#b9b3ca}</style></head><body><main>${body}</main><footer>RZM · <a href="mailto:${contact}">${contact}</a></footer></body></html>`;
}

Deno.serve((req) => {
  const privacy = new URL(req.url).searchParams.get('page') === 'privacy';
  const body = privacy ? `
    <h1>RZM Privacy Policy</h1><p>Last updated: 31 December 2026</p>
    <p>RZM is a music app operated by Nataa. Contact <a href="mailto:${contact}">${contact}</a> with privacy or account questions.</p>
    <h2>Information processed</h2><p>When you create an account, RZM processes your email address, account identifier, username and profile information. If you choose Google sign-in, Google provides account information such as your name and email. You may add profile images. During setup, the app asks for country and language and may ask for age group and occupation.</p>
    <p>Listening history, likes, playlists and preferences are stored on your device. If you explicitly enable library backup on a device, its library and settings are uploaded to your account and an existing backup may be merged into that device. If you mark a playlist public, its information can be uploaded and shown to other users. Profile information and images may also be visible to other users.</p>
    <h2>How information is used</h2><p>RZM uses this information to provide accounts and profiles, remember settings, support app features and recommendations, and operate and protect the service. Supabase hosts account and application data; Google provides Google sign-in and email delivery. The app also contacts third-party music, lyrics and import services, including YouTube Music, Spotify, SoundCloud and lyrics providers, when their features are used. Those services process requests under their own policies.</p>
    <h2>Retention and choices</h2><p>You can ask us to delete your RZM account and associated server data by contacting <a href="mailto:${contact}">${contact}</a> from the account email. Some service-provider logs or backups may remain for a limited time. Data stored only on your device is controlled through your device and is not removed by deleting your server account.</p>
    <p>This policy may change as RZM changes; the current version will be available at this address.</p>
    <p><a href="?">RZM home</a></p>` : `
    <h1>RZM</h1><p>RZM is a music app for discovering music, organizing playlists and connecting with listeners.</p>
    <p>Sign in with an RZM account or Google to use account features. Availability depends on the music and other services used by the app.</p>
    <p><a href="?page=privacy">Privacy policy</a></p>`;
  return new Response(page(privacy ? 'Privacy Policy' : 'Home', body), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=300' },
  });
});
