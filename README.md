# Family Nest

Family Nest is a family routine dashboard built with React, Vite, and Tailwind CSS.

## Run the app

Requirements: Node.js 22 and pnpm.

```sh
pnpm install
pnpm dev
```

Open the local URL Vite prints (the default port is `8443`). Run a production build with `pnpm build` and preview it with `pnpm preview`.

## Google Calendar / Nest calendar

The **Calendar** tab can sync the Google account's **primary calendar**, used as the Nest calendar in Family Nest. It adds Google events to the Today and This week lists, refreshes while the Calendar tab is open, and supports adding, editing, and deleting events.

1. In Google Cloud Console, enable the **Google Calendar API**.
2. Configure the OAuth consent screen. Create an OAuth 2.0 client ID with application type **Web application** and add the exact authorized JavaScript origins, including `http://localhost:8443` for local development and your deployed HTTPS origin.
3. Add `VITE_GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com` to the root `.env.local` file. The example variable is in `.env.example`.
4. Restart Vite, open **Calendar**, then select **Connect Google Calendar** and approve access. Use **Sync now** to refresh immediately.

The client ID is public configuration; do not add a client secret. Calendar access tokens stay in memory, so reconnect after a reload or when the token expires. Calendar syncing and event changes need an internet connection.

## Notes and checklist email

The **Notes** tab stores checklists in this browser's local storage. To send a checklist, the app calls a small server-side email service; the Resend API key and actual sender address stay on the server and are never bundled into the Vite app.

### Configure the app

Copy `.env.example` to `.env.local` and set:

- `VITE_NOTES_FROM_EMAIL`: sender label displayed in the app. It must match the sender configured on the email service.
- `VITE_NOTES_EMAIL_ENDPOINT`: the email service URL ending in `/api/send-checklist`.

Restart Vite after changing frontend environment variables. `VITE_` values are public and must not contain API keys or secrets.

### Deploy the email service on Google Cloud Run

1. Create a Resend account, verify the sending domain, and create an API key with permission to send email.
2. Store the API key in Google Secret Manager:

   ```sh
   gcloud secrets create resend-api-key --replication-policy=automatic
   gcloud secrets versions add resend-api-key --data-file=-
   ```

   When prompted, paste the Resend API key, then finish input with Ctrl+Z followed by Enter in PowerShell (or Ctrl+D on macOS/Linux).
3. Deploy the service from the repository root:

   ```sh
   gcloud run deploy family-notes-mailer --source email-service --region YOUR_REGION --allow-unauthenticated --set-env-vars "^|^NOTES_FROM_EMAIL=Family Nest <checklists@your-verified-domain.example>|ALLOWED_ORIGINS=http://localhost:8443,https://your-app.example" --set-secrets "RESEND_API_KEY=resend-api-key:latest"
   ```

   Replace the region, verified sender, and allowed origins with your values. Cloud Run prints the service URL after deployment.
4. Set `VITE_NOTES_EMAIL_ENDPOINT` to `https://YOUR_CLOUD_RUN_URL/api/send-checklist` in the app's deployment environment. Set `VITE_NOTES_FROM_EMAIL` to the same sender address, then rebuild/redeploy the Vite frontend.
5. For local testing, run the email service with `node email-service/server.mjs` and provide its server-only variables in the shell environment. Set the allowed origin to `http://localhost:8443` and the frontend endpoint to `http://localhost:8080/api/send-checklist`.

The server checks recipient and checklist data, limits sends per IP, restricts browser origins, and uses the server-configured sender. The rate limiter is per running instance; for a public launch with significant traffic, put a managed rate limiter or Cloud Armor in front of the endpoint. Never commit `.env.local`, the Resend API key, or any other secret.
