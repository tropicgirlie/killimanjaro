# Letters from Mounjaro to Kilimanjaro

The site uses Cloudflare Pages for the signup and Resend for delivery and contact management. A subscriber receives a confirmation email first. Their address joins the Resend segment only after they click the link. Luana then gets an email notification. Resend Broadcasts sends the actual letters and handles unsubscribe links.

## One-time setup

1. In Resend, add and verify `mounjarotokillimanjaro.com` as a sending domain. Add the DNS records it provides in Cloudflare.
2. Create a Resend segment called `Mounjaro to Kilimanjaro letters` and a Full access API key. Resend's Sending access key cannot manage contacts or segments, which this signup flow needs.
3. Create a Cloudflare Turnstile widget allowing `mounjarotokillimanjaro.com` and `www.mounjarotokillimanjaro.com`, then set these Cloudflare Pages production secrets for project `mounjarotokillimanjaro`:
   - `RESEND_API_KEY`: the Resend API key.
   - `RESEND_SEGMENT_ID`: the segment ID.
   - `NEWSLETTER_FROM`: e.g. `Luana <letters@mounjarotokillimanjaro.com>` (the domain must be verified).
   - `NEWSLETTER_OWNER_EMAIL`: the inbox that should receive confirmed signup notices.
   - `NEWSLETTER_CONFIRM_SECRET`: a random, private string of at least 32 characters.
   - `TURNSTILE_SITE_KEY`: the widget's public site key.
   - `TURNSTILE_SECRET_KEY`: the widget's private secret key.
4. Run `./publish.sh`. The join section only shows the signup form when all seven settings exist. Until then, it says that letters are coming soon.
5. Sign up with your own inbox, open the confirmation email and check that both the Resend segment and your notification inbox reflect the confirmed signup. Only then invite others.

Set a secret using `wrangler pages secret put SECRET_NAME --project-name mounjarotokillimanjaro`. Do not put secrets in Git or in `index.html`.

## Write and send a letter

1. Copy `entries/your-letter.json` to a new dated JSON file. Replace every bracketed placeholder with your own words. Include only experiences you want to share. `image` may be `null` or a hosted HTTPS image with `src` and `alt`.
2. Preview it: `node newsletter/letter.mjs preview newsletter/entries/YOUR-FILE.json`. This writes `newsletter-preview.html` in the project root for review.
3. Set `RESEND_API_KEY`, `RESEND_SEGMENT_ID` and `NEWSLETTER_FROM` in your local shell or a local ignored `.env` file. Create a draft: `node newsletter/letter.mjs draft newsletter/entries/YOUR-FILE.json`.
4. Review the draft in Resend. When ready, send it with `node newsletter/letter.mjs send BROADCAST_ID` using the ID printed in step 3.

The old `template.html` and `entries/example.json` remain as visual experiments. The example contains fictional diary and medication details and must never be sent. The new letter format leaves all personal content to you. No broadcast is created or sent during site setup.
