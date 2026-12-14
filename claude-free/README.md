# Claude Free web app

This is a Progressive Web App (PWA) for iPhone Safari. It does not require App Store distribution or an Apple Developer Program subscription. On iPhone, open the hosted HTTPS page in Safari, choose **Share → Add to Home Screen**, then launch it from the new icon.

## Connect

1. Open Connection settings.
2. Enter the OmniRoute HTTPS API endpoint ending in `/v1`.
3. Paste the dedicated OmniRoute API key and connect.
4. Choose a model and start chatting.

The key stays in memory in the current browser tab. It is not written into the app files or saved in browser storage. Reloading or closing the tab clears it. The endpoint preference is saved locally.

## Hosting and current limits

The app must be served from HTTPS for iPhone Home Screen installation and service-worker support. OmniRoute must also be reachable from the phone. The current OmniRoute address is a Tailscale hostname; without a public tunnel the iPhone needs to be on the same tailnet. The public Tailscale Funnel setup has not completed yet.

This web app talks directly to OmniRoute, so the server must allow browser requests from the web app's origin (CORS). No provider credentials or API keys are included in these files.
