<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/9f348c6e-d6b6-4171-ac7a-16280655b9c8

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. The Firebase web app configuration for `my-samard-tracking-app` is in `firebase-app-config.json`.
3. Run the app:
   `npm run dev`

## AI assistant and Telegram

The web chat works on Firebase Hosting: enter your Gemini API key in Settings. The key is kept in that browser's local storage and sent directly to Gemini. Each proposed entry needs confirmation before saving.

Telegram automation requires a Firebase Blaze project and Cloud Functions. Once the project has been upgraded, store credentials as Firebase secrets (the CLI prompts for their values):

```sh
firebase functions:secrets:set GEMINI_API_KEY --project my-samard-tracking-app
firebase functions:secrets:set TELEGRAM_BOT_TOKEN --project my-samard-tracking-app
```

Then deploy Functions and Hosting:

```sh
npm install --prefix functions
npm run build
firebase deploy --only functions,hosting --project my-samard-tracking-app
firebase functions:secrets:access TELEGRAM_BOT_TOKEN --project my-samard-tracking-app | node functions/setup-telegram-webhook.js
```

Set `NEXT_PUBLIC_TELEGRAM_ENABLED=true` for the Hosting build after the backend is deployed. The last command sends the bot token to the local setup script through stdin and does not print it. In Settings, create a Telegram connection link, open it in a private Telegram chat, then send an income or expense message. Telegram messages with valid entries save automatically.
