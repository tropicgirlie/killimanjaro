# Letters from Mounjaro to Kilimanjaro

The site uses Cloudflare Pages for signup and Resend for delivery and contact management. A subscriber receives a confirmation email first. Their address joins the Resend segment only after they click the link. Luana then gets an email notification. Resend Broadcasts sends the actual letters and handles unsubscribe links.

**Live status (27 November 2026):** The domain is verified in Resend, the signup form is live, and a real signup with `luanagbc@gmail.com` completed the confirmation, segment membership and owner notification. The API key and Turnstile secret are stored only as encrypted Cloudflare Pages production secrets.

## One-time setup

1. In Resend, add and verify `mounjarotokillimanjaro.com` as a sending domain. Add the DNS records it provides in Cloudflare.
2. Create a Resend segment called `Mounjaro to Kilimanjaro letters` and a Full access API key. Resend's Sending access key cannot manage contacts or segments, which this signup flow needs.
3. Create a Cloudflare Turnstile widget allowing `mounjarotokillimanjaro.com` (this also covers `www`), then set these Cloudflare Pages production secrets for project `mounjarotokillimanjaro`:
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

## Write and send a letter in Resend

1. Open [Resend Broadcasts](https://resend.com/broadcasts) and create a broadcast.
2. Choose the **Mounjaro to Kilimanjaro letters** segment as the audience. Set the sender to `Luana <letters@mounjarotokillimanjaro.com>`.
3. Write a subject, preview and letter using only experiences you want to share. Save it as a draft and send yourself a test email.
4. Review the test on a phone and desktop. When the letter is ready, use Resend's Send or Schedule action. No newsletter has been sent by the signup setup.

## The designed diary template

The orange, olive and paper source design is kept in `diary-template.mustache`. It is a source file, not a browser preview. Previewing an issue writes the finished design to `filled-newsletter.html`, `template.html` and the project-root `newsletter-preview.html`. Older HTML paths also receive the finished preview so previously opened tabs no longer show placeholders. The same source is used for Resend drafts. An issue can show a starting weight, a weekly log, movement plans and a route plan independently. Leave unreported measurements and activities out of the entry; the corresponding blocks stay hidden.

1. Copy `entries/your-letter.json` to a new dated JSON file. Replace bracketed placeholders with your words. Include only experiences you want to share. `hero` and `photo` may be `null` or a hosted HTTPS image with `src` and `alt`.
2. Preview it: `node newsletter/letter.mjs preview newsletter/entries/YOUR-FILE.json`. Open `newsletter/filled-newsletter.html` to see the finished layout. All rendered previews are ignored by Git, so personal drafts do not enter the public repository.
   For a private local image, use a relative PNG, JPEG or WebP path in the entry. Previewing embeds it in the local HTML. Before creating a Resend draft, host the selected image and replace that path with an HTTPS URL; the draft command refuses local image paths.
3. If you have your own Resend API key available locally, set `RESEND_API_KEY`, `RESEND_SEGMENT_ID` and `NEWSLETTER_FROM` in your local shell or a local ignored `.env` file. Create a draft: `node newsletter/letter.mjs draft newsletter/entries/YOUR-FILE.json`. The Cloudflare Pages copy of the API key cannot be read back into your shell.
4. Review the API draft in Resend. Resend lets you view API drafts there, but editing and sending must stay in the API workflow. Make content changes in the JSON, create a fresh draft, and when ready send it with `node newsletter/letter.mjs send BROADCAST_ID` using the ID printed in step 3. [Resend documents this API/editor distinction](https://resend.com/blog/broadcast-api).

`entries/example.json` contains fictional diary and medication details and must never be sent. The script rejects it. Earlier design experiments are in `archive/`. No broadcast is created or sent during site setup.
