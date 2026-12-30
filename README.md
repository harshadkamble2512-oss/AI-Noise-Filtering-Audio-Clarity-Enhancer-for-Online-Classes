# AI-Noise-Filtering-Audio-Clarity-Enhancer-for-Online-Classes

Final Year Project

# ClassClarity AI -- AI Noise-Filtering & Audio Clarity Enhancer for Online Classes

An online classroom application that combines real-time audio/video
meetings with AI-powered noise filtering to improve speech clarity
during online classes.

## Project Overview

ClassClarity AI is designed to provide a virtual classroom experience for
teachers and students. Users can register or sign in, create or join
meetings, communicate through audio/video, share their screens, and use
an AI noise-filtering service to reduce background noise.

## Key Features

- Student and teacher registration and login
- Google Sign-In and Google Sign-Up
- JWT-based authentication
- Create and join online meetings
- Multi-user audio/video communication using WebRTC
- Real-time meeting signaling using Socket.IO
- AI-based live noise filtering using DeepFilterNet
- Microphone and camera ON/OFF controls
- Camera-off avatar display
- Google profile photo and initials-based avatar
- Host badge and meeting duration timer
- Host can end the meeting; participants can leave
- Screen sharing
- Live meeting chat
- Active-speaker highlighting

## Technology Stack

Layer Technologies

---

Frontend React, Vite, JavaScript, CSS
Backend Node.js, Express.js
Real-time communication Socket.IO, WebRTC
Database MongoDB, Mongoose
Authentication JWT, Google OAuth
AI service Python, FastAPI, DeepFilterNet / DeepFilterNet3
Version control Git, GitHub

## Project Structure

```text
AI-ClassRoom/
├── Backend/
│   ├── config/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── server.js
│   └── package.json
├── Frontend/
│   └── Frontend/
│       ├── public/
│       ├── src/
│       ├── package.json
│       └── vite.config.js
└── ai-service/
    ├── app.py
    └── requirements.txt
```

> Folder names may vary slightly depending on the latest local project
> structure.

## Requirements

Install the following before running the project:

- Node.js and npm
- Python 3
- MongoDB Atlas account or a local MongoDB instance
- Git
- A modern browser with microphone access

## Run the Project Locally

Run each service in a separate terminal.

### 1. Backend

```bash
cd Backend
npm install
```

Create a `.env` file in the `Backend` folder. Add the environment
variables required by your backend code. Example placeholders:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

Do not commit real credentials or `.env` files to GitHub.

Start the backend:

```bash
npm run dev
```

If the project does not define a `dev` script, use the start script
configured in `Backend/package.json`.

### 2. AI Noise-Filtering Service

```bash
cd ai-service
```

Create and activate a virtual environment (Windows):

```cmd
python -m venv venv
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI service:

```bash
python -m uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

Health check:

```text
http://localhost:8000/health
```

Keep the AI service terminal running while testing live noise filtering.

### 3. Frontend

Open another terminal:

```bash
cd Frontend/Frontend
npm install
npm run dev
```

Open the local URL shown by Vite, usually:

```text
http://localhost:5173
```

## Local Service URLs

Service Local URL

---

Frontend http://localhost:5173
Backend http://localhost:5000
AI service http://localhost:8000
AI health check http://localhost:8000/health

These are development URLs. Production deployment requires production
URLs and environment variables to be configured.

## How It Works

1.  A user registers or signs in.
2.  A teacher creates a meeting and students join using the meeting
    code.
3.  The backend validates users and manages meeting-related API
    requests.
4.  Socket.IO exchanges meeting events and WebRTC signaling information.
5.  WebRTC carries real-time audio and video between participants.
6.  The AI service processes microphone audio to reduce background noise
    before the enhanced audio is shared.
7.  Participants can use chat, screen sharing, camera and microphone
    controls during the meeting.

## Testing Checklist

- [ ] Register using email and password
- [ ] Sign in using email and password
- [ ] Sign in / sign up using Google
- [ ] Create a meeting as a teacher
- [ ] Join a meeting as another user
- [ ] Test audio and video with multiple browser windows/devices
- [ ] Test microphone ON/OFF
- [ ] Test camera ON/OFF and confirm remote audio continues
- [ ] Test AI noise filter ON/OFF
- [ ] Test screen sharing
- [ ] Test live meeting chat
- [ ] Test host badge, meeting timer, leave meeting and end meeting
- [ ] Test avatars for Google and normal users

## Deployment

The intended deployment plan is:

- Frontend: Vercel
- Node.js backend: a hosting service that supports persistent HTTP and
  Socket.IO connections
- Database: MongoDB Atlas
- Python AI service: a Python-capable host with sufficient memory and
  support for the required audio/ML dependencies

Free hosting plans may have sleep, memory, execution-time, or bandwidth
limitations. In particular, verify that the Python AI service can load
the DeepFilterNet model and maintain WebSocket connections on the
selected host before relying on it for a live demo.

## Security Notes

- Never upload `.env` files, API secrets, database credentials, JWT
  secrets, or OAuth secrets to GitHub.
- Configure production environment variables in the hosting provider
  dashboard.
- Restrict MongoDB network access appropriately.
- Use HTTPS/WSS production URLs.
- Configure CORS to allow only the deployed frontend origin.
- Review authentication and authorization before public use.

## Project Status

Core authentication, meeting communication, AI noise filtering, screen
sharing, chat, avatars, and meeting controls have been implemented and
tested locally. Complete system testing and production deployment are
the next project stages.

## Author

**ClassClarity AI -- AI Noise-Filtering & Audio Clarity Enhancer for Online
Classes**

Developed as an academic project.
