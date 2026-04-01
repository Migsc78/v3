<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1OPG0bV-MsnogcGgr-IHKlcHDnywohX6l

## Run Locally

**Prerequisites:** Node.js and Python 3.11

1. Install frontend dependencies:
   `npm install`
2. Create the backend virtual environment:
   `py -3.11 -m venv .venv311`
3. Install backend dependencies:
   `.venv311\Scripts\python.exe -m pip install -r backend\requirements.txt`
4. Set the `GEMINI_API_KEY` in `.env.local` to your Gemini API key
5. Run the full app:
   `npm run dev`

The frontend runs at `http://127.0.0.1:5173` and the backend runs at `http://127.0.0.1:8000`.
