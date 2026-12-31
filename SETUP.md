# Set up Gawaflow

The app opens at https://shilrickmonsuller.github.io/gawaflow/ once Part 1 is done. Until Part 2 is done, it works without accounts and keeps your work in that browser only.

## Part 1: Put it online (2 minutes)

1. In this repository, open **Settings > Pages**.
2. Choose **Deploy from a branch**, then **main** and **/ (root)**, then **Save**.
3. Wait a minute or two and open the address above.

## Part 2: Turn on Google sign-in and team sharing (10 minutes)

Use a **new** Firebase project, so team data never mixes with your other apps.

1. Open https://console.firebase.google.com and click **Create a project**. Name it `Gawaflow`. Turn Google Analytics off and stay on the free **Spark** plan.
2. Open **Authentication > Get started > Google** and switch it on. Set the public name to `Gawaflow`, choose your support email, then **Save**.
3. Open **Authentication > Settings > Authorized domains > Add domain** and add `shilrickmonsuller.github.io`.
4. Open **Firestore Database > Create database**. Choose `asia-southeast1` (Singapore) and **production mode**. You can't change the location later.
5. Open the **Rules** tab, delete what is there, paste everything from [firestore.rules](firestore.rules), and click **Publish**. Don't skip this. The rules are what keep one team from seeing another team's work.
6. Click the gear, then **Project settings**. Under **Your apps**, click the web icon `</>`, name it `Gawaflow web`, and click **Register app**. Leave Firebase Hosting off.
7. Copy **apiKey**, **authDomain**, **projectId** and **appId** into [config.js](config.js). These four values are meant to be public.

## Part 3: Turn on file uploads (3 minutes)

Files are saved in the Google Drive of the person who uploads them, in a folder called **Gawaflow**.

1. Open https://console.cloud.google.com/apis/library/drive.googleapis.com and choose the **Gawaflow** project at the top.
2. Click **Enable**.
3. In the app, open a task, tap **Connect Google Drive to upload files**, and allow access. If Google shows a permission box for Drive, tick it.

Google asks you to connect again after about an hour. This is normal.

In a shared workspace, a file is also shared, to view only, with the people who are in the workspace at that moment. Someone who joins later needs you to share older files in Drive. Someone you remove keeps access to files already shared until you unshare them in Drive.

## Check that sharing is safe

Do this once before you add client work:

1. Sign in with a second Gmail account in a private window. It should see none of your work.
2. In your own account, invite that Gmail to one workspace. It should see an invite, and after joining, only that workspace.
3. Remove it again. The workspace should disappear from that account.

## If something goes wrong

| What you see | What to do |
|---|---|
| This web address is not allowed to sign in yet | Do Part 2, step 3 again. |
| Google sign-in is not turned on in Firebase yet | Do Part 2, step 2 again. |
| Your work could not be opened | The rules are not published. Do Part 2, step 5 again. |
| Google Drive is not turned on for this app yet | Do Part 3, step 2. Wait a few minutes, then try again. |
| A teammate sees no invite | They must sign in with exactly the Gmail address you invited. |
| The old version still shows | Close the app fully and open it again while online. |

To let Claude add tasks for you, see [CLAUDE-SETUP.md](CLAUDE-SETUP.md).
