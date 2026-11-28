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
