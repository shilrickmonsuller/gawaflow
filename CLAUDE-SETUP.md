# Connect Claude to Gawaflow (about 10 minutes, free)

Finish [SETUP.md](SETUP.md) first. A small program in your own Cloudflare account passes Claude's requests to Gawaflow. It works as you, under the same security rules as the app. It can add and change tasks, projects and hours, but it cannot delete anything, and it cannot see your Clients page.

## 1. Create the worker

1. Sign in at https://dash.cloudflare.com and open **Workers & Pages** (it may be under **Compute**).
2. Create a Worker from the **Hello World** starter. Name it `gawaflow-claude` and click **Deploy**. Keep it separate from your My to-dos worker.
3. Click **Edit code**. Delete everything, paste all of [claude-connector/worker.js](claude-connector/worker.js), and click **Deploy**. Near the top, `API_KEY` and `PROJECT` must hold the same apiKey and projectId as [config.js](config.js).

## 2. Add the two secrets

1. In Gawaflow, open **Account and team > Connect to Claude**.
2. In Cloudflare, open the worker's **Settings > Variables and Secrets** and click **Add**.
3. Choose type **Secret**, name it `GAWA_TOKEN`, and paste the value from the app.
4. Add a second **Secret** named `GAWA_KEY` with the other value, then click **Deploy**.

## 3. Add it to Claude

1. Copy the worker's address from Cloudflare. It looks like `https://gawaflow-claude.yourname.workers.dev`.
2. In Gawaflow, paste it under **Your worker address** and tap **Copy the connector address for Claude**.
3. In Claude's connector settings, choose **Add custom connector**, name it `Gawaflow`, and paste the address. Leave the sign-in (OAuth) fields empty.
4. To let Claude attach files, also connect **Google Drive** in Claude.

## 4. Try it

- "What's due this week in Gawaflow?"
- "Add a task to Client CRM setup: test the lead form, due Friday, high priority."
- "Save this file to my Drive and attach it to the lead form task."

Files that Claude saves are in your Drive only. Share them in Drive if teammates need to open them.

## Keep it safe

- `GAWA_TOKEN`, `GAWA_KEY` and the full connector address work like passwords. Paste them only into Cloudflare and Claude's connector settings, never into a chat, a screenshot or this repository.
- To disconnect, delete the worker in Cloudflare and remove the connector in Claude.
- If a secret leaks, delete the worker right away. A leaked `GAWA_TOKEN` can still be used on its own. To end it, open Firebase **Authentication > Users**, disable your user, wait an hour, then enable it and sign in again.
