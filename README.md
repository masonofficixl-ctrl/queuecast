# QUEUECAST
## Get the installer (once, free, no terminal)
1. Create a GitHub repository and upload everything in this folder, including the .github folder.
2. Open the Actions tab, open the finished "Build Windows installer" run, and download QUEUECAST-Setup.
3. Unzip it. Attach QUEUECAST-Setup.exe to a GitHub Release (public repository) and share that link.

Windows may warn about an unknown publisher because the installer is not code-signed.

## Streamers
Install, open, go to TikTok Connection, enter your username while LIVE, and click Connect.
In Overlay Studio, copy the link and add it as a browser/link source. Keep QUEUECAST open while streaming.

## Limits
TikTok has no official LIVE chat API. This uses tiktok-live-connector, an unofficial library that relies on a third-party signing service (Euler Stream). It can be rate limited or stop working.
