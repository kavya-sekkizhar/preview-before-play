# Preview Before Play

Preview Before Play is a parent-operated prototype for reviewing individual YouTube videos against a customizable viewing rubric. It shows what the model flagged, where it happened, and which rubric version was applied. The app does not block content on YouTube.

[Open Preview Before Play](https://preview-before-play.kavyaussheik.chatgpt.site) · **Free to use. No sign-in needed.** · Available to U.S. adults 18+.

## Why I built it

When parents preview a video to decide whether it’s suitable for their child, a transcript can tell them what was said. It can miss what happens on screen, how a line is delivered, or what a scene implies. Watching the whole video gives them that context, but takes time.

I built Preview Before Play to analyze footage and audio against rules parents choose, then flag moments with timestamps and short explanations. That helps parents make a faster, more informed decision about whether the video is suitable for their child to watch. The final call stays with the parent.

## How it works

1. **Set a rubric.** Choose Accept, Queue for Preview, or Reject for each content dimension.
2. **Submit a video.** Paste one public YouTube or Shorts link. The app checks the reported duration before requesting video analysis and does not send videos longer than 30 minutes to the model. The scan shows elapsed time and status below the input, not an estimated percent complete.
3. **Review the result.** The verdict and any flagged timestamps appear below the scan field, with a shortcut to the matching Analyzed Videos collection: Approved, Queued for Preview, or Rejected. Cards show the YouTube title when available, rubric version, and analysis date. Older results can load the title without rescanning.
4. **Make the final call.** A parent can approve or reject a queued video and revise that decision later. Results retain the rubric version and distinguish app verdicts from parent decisions.

**Approved** means the model returned a complete assessment without detecting a rule violation. It is not a guarantee. An incomplete scan is never auto-approved. The app does not scan channels, playlists, or uploads on a schedule.

## How your rubric and watchlist are saved

The hosted app asks you to confirm you’re 18 or older and agree to its [privacy policy and terms](https://preview-before-play.kavyaussheik.chatgpt.site/privacy). The app itself doesn’t require an account.

When you confirm, the app creates a private browser session. Your rubric, rubric history, YouTube links, scan results, and review decisions are stored on the server. A cookie lets the app find that workspace again when you return in the same browser. The cookie doesn’t contain your watchlist or the videos.

Workspaces don’t sync across browsers or devices. Clearing cookies, switching browsers, or using a new private-browsing session starts a new workspace. The browser session expires 180 days after it’s created. The app doesn’t save copies of YouTube videos. To remove your data from the app, use **Delete this workspace** under **How it works** before clearing cookies.

## Implementation and limits

The hosted release limits scans to one per browser per Pacific day and five per day or twenty per month across the app.

- The YouTube Data API supplies video metadata. Gemini receives the public link and rubric for footage and audio analysis. The server validates the returned flags before assigning an outcome.
- The app stores links, assessments, rubric versions, and reviewer decisions, not video files.
- The local runner in this repository is a single-user developer version. It uses a `local.sqlite` file on your computer instead of the hosted browser sessions. **Do not expose it to the internet.** Production credentials and hosting configuration are not included.
- Tests use mocked provider responses. They cover duration limits, rubric versions, decision history, incomplete scans, and the scan status and result flow. They do not measure model accuracy.

The static-TV background was generated with OpenAI image generation for this project.

## Developer Setup

### Run locally

Requires **Node.js 24 or newer**. There are no package dependencies to install.

```sh
npm test
npm start
```

Open the loopback URL printed in the terminal. Set a rubric and use the in-app **How it works** guide. The automated tests check the duration boundary without calling Google. The local runner can also display the uploader when YouTube returns it; the hosted app does not currently show uploader names.

Live video analysis is off by default. For authorized local development, copy `.env.example` to `.env`, set both provider keys, set `LIVE_SCANS=true`, and start with `npm run build && node --env-file=.env local.mjs`. The browser never asks for keys; the server reads them from its environment. Don’t commit `.env`. Check provider terms, availability, quotas, and billing before making live requests.
