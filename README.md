# Facebook Post Photos Downloader

Tampermonkey / Greasemonkey userscript that downloads **all photos of a Facebook post** in one click, at the largest size Facebook serves (usually 2048 px).

## Install
- Greasy Fork: add the link here once the script page is synced.
- Or open `fb-post-photos-downloader.user.js` here on GitHub, click **Raw**, and Tampermonkey will offer to install it.

## Use
1. Open the post and click its **first photo** so it opens in the photo viewer.
2. Click the blue **⬇ Download all photos** button (bottom-left). It only appears on photos that belong to a post.
3. Photos are saved to your Downloads folder as `fb_photo_DATE_TIME_01.jpg`, `_02`, … in post order.
4. Click the button again (it turns red while running) to stop early.

If Tampermonkey asks for permission to download, choose **Always allow**.

See [CHANGELOG.md](CHANGELOG.md) for versions. MIT licensed.
