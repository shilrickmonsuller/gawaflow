/* Gawaflow: settings for Google sign-in and team sharing. SETUP.md has the steps.
   While these say PASTE, the app works without accounts and keeps everything on the device.
   These values are not secret. firestore.rules is what protects people's work. */
window.GAWAFLOW_CONFIG = {
  firebase: {
    apiKey: "PASTE-API-KEY",
    authDomain: "PASTE-AUTH-DOMAIN",
    projectId: "PASTE-PROJECT-ID",
    appId: "PASTE-APP-ID"
  }
};
