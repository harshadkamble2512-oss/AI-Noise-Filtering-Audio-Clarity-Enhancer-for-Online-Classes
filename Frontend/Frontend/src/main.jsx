import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { GoogleOAuthProvider } from '@react-oauth/google'

createRoot(document.getElementById('root')).render(
  <StrictMode>
  <GoogleOAuthProvider clientId="166363326591-63soandqn22jh04b9jjt5d6s5n95qqcr.apps.googleusercontent.com">
    <App />
  </GoogleOAuthProvider>
</StrictMode>
)
