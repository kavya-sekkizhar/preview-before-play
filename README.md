# Preview Before Play

Preview Before Play is a parent-operated prototype for reviewing individual YouTube videos against a customizable viewing rubric. It shows what the model flagged, where it happened, and which rubric version was applied. The app does not block content on YouTube.

## Why I built it

When parents preview a video to decide whether it’s suitable for their child, a transcript can tell them what was said. It can miss what happens on screen, how a line is delivered, or what a scene implies. Watching the whole video gives them that context, but takes time.

I built Preview Before Play to analyze footage and audio against rules parents choose, then flag moments with timestamps and short explanations. That helps parents make a faster, more informed decision about whether the video is suitable for their child to watch. The final call stays with the parent.

## How it works

1. **Set a rubric.** Choose Accept, Queue for Preview, or Reject for each content dimension.
2. **Submit a video.** Paste one public YouTube or Shorts link. The app checks the reported duration before requesting video analysis and does not send videos longer than 30 minutes to the model.
3. **Review the result.** Analyzed Videos groups results into Approved, Queued for Preview, and Rejected. When available, flags include timestamp links and an explanation.
4. **Make the final call.** A parent can approve or reject a queued video and revise that decision later. Results retain the rubric version and distinguish app verdicts from parent decisions.

**Approved** means the model returned a complete assessment without detecting a rule violation. It is not a guarantee. An incomplete scan is never auto-approved. The app does not scan channels, playlists, or uploads on a schedule.

## Implementation and limits

- The YouTube Data API supplies video metadata. Gemini receives the public link and rubric for footage and audio analysis. The server validates the returned flags before assigning an outcome.
- The app stores links, assessments, rubric versions, and reviewer decisions, not video files.
- The local runner uses a fresh single-user SQLite database. **Do not expose it to the internet.** A hosted deployment needs a trusted sign-in gateway, per-user storage, and managed secrets; this repository does not include production credentials or deployment configuration.
- Tests use mocked provider responses. They cover duration limits, rubric versions, decision history, and incomplete scans. They do not measure model accuracy.

The static-TV background was generated with OpenAI image generation for this project.

## Developer Setup

### Run locally

Requires **Node.js 24 or newer**. There are no package dependencies to install.

```sh
npm test
npm start
```

Open the loopback URL printed in the terminal. Set a rubric and use the in-app **How it works** guide. You can check the duration boundary without calling Google.

Live video analysis is off by default. For authorized local development, copy `.env.example` to `.env`, set both provider keys, set `LIVE_SCANS=true`, and start with `npm run build && node --env-file=.env local.mjs`. The browser never asks for keys; the server reads them from its environment. Don’t commit `.env`. Check provider terms, availability, quotas, and billing before making live requests.
