# Digi Detox — Digital Detox Tracker

A mindful, phone-first digital detox web application designed with the **Notion** design philosophy and a nostalgic, calm visual aesthetic (warm paper warmth, cerulean skies, floating chairs, and hand-drawn accents).

Built with plain **HTML/CSS/JS** on the client, zero framework bloat, complete client-side data persistence in `localStorage`, and **ONE** Vercel Serverless Function at `/api/coach.js` powered by Google's Gemini API.

---

## ✨ Features & Views

1. **🧭 Today (`the compass`)**:
   - Log minutes across 4 core categories: **Social**, **Entertainment**, **Study**, and **Other**.
   - Quick addition buttons (`+15m`, `+30m`, `+1h`) and manual minute inputs.
   - Circular SVG progress ring tracking total time vs daily boundary.
   - Dynamic over/under limit status cards and supportive messages.

2. **🎯 Goals (`the blueprint`)**:
   - Daily limit customization per category.
   - Weekly reduction percentage slider (automatic compounding week-by-week reduction from your baseline start date).
   - Protected phone-free **Detox Windows** with instant toggle switches:
     - First hour after waking
     - Meals (Breakfast, Lunch, Dinner)
     - 1 hour before bed

3. **☁️ Detox (`active drift`)**:
   - Countdown timer with 15, 30, and 60-minute presets + custom durations.
   - Immersive **Calm Fullscreen Zen Mode** featuring drifting clouds, floating school chairs, and rhythmic breathing guide.
   - Harmonic Tibetan singing bowl completion chime generated via the Web Audio API (zero audio file dependencies).
   - Persistent log of completed detox sessions and total mindful minutes.

4. **📈 Progress (`marginalia`)**:
   - Interactive 14-day screen time line chart powered by **Chart.js** (loaded via cdnjs) with reference limit line.
   - Before-vs-after comparative trajectory analysis (Week 1 baseline vs Latest Week) with percentage reduction.
   - Current streak counter (days under the limit).
   - Milestone badges (**Active Drift** for 3 days, **Clear Horizon** for 7 days, and **Open Canvas** for 14 days).

5. **✒️ Coach (`the mentor`)**:
   - "Get my plan" button sending the last 14 days of data to `/api/coach`.
   - Vercel Serverless Function communicating with Google's Gemini REST API using `x-goog-api-key`.
   - Structured Notion-style output:
     1. Biggest Problem Category / App
     2. 3 Replacement Activities
     3. One Notification Tip
     4. One Environment Tip
     5. Short Encouragement
   - Built-in graceful offline heuristic fallback if offline or during testing.

6. **✓ Checklist (`core ideals`)**:
   - Research-backed digital detox habits grouped into **Notification Control** and **Environment Design**.
   - Ticked-off persistent state with live progress bar.
   - Custom habit creation input.

7. **⚡ Demo & Reset**:
   - **Load Demo Data**: Instantly fills 14 days of realistic falling screen time (starting around 7 hours/day and gracefully dropping to ~4 hours) and completed detox sessions.
   - **Reset Data**: Safely clears all tracker data and restores a clean slate.

---

## 🤖 Gemini AI Suite (`/api/ai.js`)

A single, unified Vercel Serverless Function at `/api/ai.js` handling 5 intelligent modes powered by Google Gemini:

1. **`mode: "scan"` (Today View)**:
   - Upload phone screenshot of Screen Time / Digital Wellbeing.
   - Resized and compressed in browser (max 1280px, JPEG quality 0.7) to stay safely under Vercel's 4.5 MB body limit.
   - Gemini parses per-app minutes and sorts into Social, Entertainment, Study, or Other.
   - Shows an editable table before adding to today's log. Image is never stored.

2. **`mode: "chat"` (Floating Coach on Every View)**:
   - Floating "Ask coach" button opens an interactive chat drawer.
   - Passes user's last 14 days of data, goals, and last 6 messages.
   - Replies in 3 to 5 supportive, non-medical sentences.
   - Includes compassionate safety safeguards if self-harm or severe distress is mentioned.

3. **`mode: "urge"` (Detox View)**:
   - "I want to scroll" intervention button.
   - Formulates an immediate 60-second dopamine reset: compassionate reflection line, immediate physical replacement activity, and 3 guided breathing steps with live 60-second countdown.
   - Automatically logs a 1-minute detox session upon completion.

4. **`mode: "setup"` (Goals View)**:
   - "Suggest my limits" opens a routine architect form (wake time, sleep time, work hours, distracting apps).
   - Gemini recommends category limits and a weekly reduction percentage with clear reasoning.
   - Includes one-click Apply and Cancel actions.

5. **`mode: "checklist"` (Checklist View)**:
   - "Personalise my checklist" tailors 6 practical habits (3 Notification Control, 3 Environment Design) based on top distractions.
   - One-click "Add all" appends them to your active checklist.

*Note: All modes feature friendly loading states, retry buttons, a 10-second client-side rate limit cooldown, and robust offline heuristic fallbacks.*

---

## 🎨 Design System & Visual Identity

Modern, premium digital wellness SaaS aesthetic:
- **Palette**:
  - `Primary Forest Green`: `#183D32`
  - `Soft Sage Green`: `#A8BDAA`
  - `Muted Mint`: `#DCEBE0`
  - `Warm Off-White`: `#F7F8F5`
  - `Deep Charcoal Text`: `#202A26`
  - `Card Crisp White`: `#FFFFFF`
  - `Subtle Neutral Borders`: `#E5E8E2`
- **Typography**: Manrope, Plus Jakarta Sans, and Inter with clean tabular metrics and responsive layouts.

---

## 🚀 Deployment on Vercel

1. Push this repository to GitHub or run `vercel` in your terminal:
   ```bash
   vercel
   ```
2. In your Vercel Project Settings, add the Environment Variables:
   - `GEMINI_API_KEY`: Your Google Gemini API Key from [Google AI Studio](https://aistudio.google.com/).
   - `GEMINI_MODEL`: (Optional, defaults to `gemini-2.5-flash`).

3. The function `/api/coach.js` runs with a maximum duration of 30 seconds as specified in `vercel.json`.

---

## 💻 Local Testing

You can run any local static file server, for example:
```bash
npx serve .
# or
python -m http.server 3000
```
Open `http://localhost:3000` in your mobile device or browser.
