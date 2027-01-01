# Preface Fitness

Public website and owner dashboard for Preface Fitness in Yahiyaganj, Lucknow.

[Open the gym website](https://abhaykushwaha29004.github.io/preface-fitness/) and choose **Owner Login** to open the dashboard.

## Project

- `docs/index.html` includes the landing page, programs, trainer profiles, gallery, plans and WhatsApp enquiry form.
- `docs/dashboard.html` contains 22 dashboard views including members, payments, attendance, expenses, staff, coaching and reports. The K45 Pro workflow imports attendance files.
- `supabase/schema.sql` defines the private database tables, permissions and owner-only read and save functions.
- `tests/` contains browser checks with synthetic records and simulated cloud responses.

## Hosting

Publish the `docs` directory via HTTPS. On GitHub Pages, use the main branch and /docs. The two HTML files include their assets and do not need a frontend build. The optional _headers file is for compatible static hosts.

The dashboard uses Supabase Auth and the browser publishable key. A signed-in user needs a verified email on the database owner list. Keep all service keys, owner passwords, photos of members, private backups and attendance exports outside this repository.

## Development

Run `python -m http.server 8080 --directory docs` and open http://localhost:8080. The dashboard connects to the configured gym service. Use a separate Supabase project for development. For a new instance, run the schema in an empty project, configure a verified owner in Supabase Auth and add their lowercase email to pf_private.owners. Replace the Supabase origin and browser publishable key in dashboard.html, including the allowed connection origin. Recompute the inline script SHA-256 in the content security policy whenever the script changes.

For tests, install Node.js, run `npm install` and `npx playwright-core install chromium`, then `npm test`. To use an installed Chromium browser, set BROWSER_PATH to its executable first.

Developed by **Abhay Kushwaha** · [kushwahaabhay828@gmail.com](mailto:kushwahaabhay828@gmail.com)
