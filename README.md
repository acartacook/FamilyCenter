# Family Nest

Family Nest is a family routine dashboard for tracking chores, earning stars, and redeeming rewards. It is built with React, Vite, and Tailwind CSS, and can be installed as a landscape Progressive Web App (PWA).

## Requirements

- Node.js 22 (see `.mise.toml`)
- pnpm

## Launch locally

1. Open a terminal in the project directory.
2. Install dependencies:

   ```sh
   pnpm install
   ```

3. Start the development server:

   ```sh
   pnpm dev
   ```

4. Open the URL printed by Vite. The configured default port is `8443`; the `PORT` environment variable can override it.

When opened inside Figma Make, the development server is normally started for you; use the workspace preview instead of starting a second server.

## Production build

Build the optimized app and generated PWA service worker:

```sh
pnpm build
```

To serve the production build locally:

```sh
pnpm preview
```

Open the preview URL printed by Vite. PWA installation requires a secure context: use HTTPS when deployed, or `localhost` for local testing. On Android, open the app in a supported browser and use its install option to add Family Nest to the home screen.

## Google Calendar setup

Calendar sync uses browser OAuth and the Google Calendar API. Connected Family Nest users can read the current week and add, edit, or delete events directly on their Google Calendar **primary calendar**. Google-side changes are refreshed while the Calendar view is open; use **Sync now** to refresh immediately.

1. In Google Cloud Console, enable the **Google Calendar API** for your project.
2. Configure the OAuth consent screen and add your Google account as a test user if the app is in testing mode.
3. Create an OAuth 2.0 client ID with application type **Web application**. Add the exact app origins under **Authorized JavaScript origins**, for example `http://localhost:8443` for local use and your deployed HTTPS origin.
4. Copy the client ID (not a client secret) into a root-level `.env.local` file:

   ```dotenv
   VITE_GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
   ```

5. Restart the Vite server, open **Calendar**, then choose **Connect Google Calendar** and authorize access.

The OAuth client ID is public configuration; never put a client secret in this frontend app. Access tokens are held in memory only, so reconnect after a reload or when Google authorization expires. Calendar changes require an internet connection. This frontend-only setup does not run background sync while the app is closed.

## Data and offline use

Profiles, including each child's Younger/Older experience, chores, rewards, daily completion state, star balances, and transaction history are stored in the browser's local storage on that device. Uploaded chore and reward images are resized to 512px and stored as blobs in IndexedDB. Legacy uploaded images are migrated on startup. This data is not synced between devices. Clearing the browser's site data removes the saved family data. The service worker precaches the app shell, starter images, and completion/star artwork for offline launch after the first successful online visit.

Parents can switch a child's age group and use **Add starter items** in Parent Mode to preview, customize, and assign the bundled picture chores and rewards. Older remains the default for existing profiles. A child cannot change their own age group.

## Useful scripts

- `pnpm dev` — start the Vite development server with hot reload
- `pnpm build` — create the production bundle in `dist/`
- `pnpm preview` — preview the production bundle locally
- `pnpm format` — format project files with oxfmt
