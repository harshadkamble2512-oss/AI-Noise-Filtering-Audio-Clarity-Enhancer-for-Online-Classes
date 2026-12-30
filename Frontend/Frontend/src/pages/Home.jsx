
import { Link } from "react-router-dom";

import Navbar from "../components/Navbar";
import FeatureCard from "../components/FeatureCard";

function Home() {
  return (
    <>
      <Navbar />

      <main>
        <section className="hero">
          <div className="hero-content">
            <span className="badge">
              AI-POWERED AUDIO ENHANCEMENT
            </span>

            <h1>
              Clear Sound.
              <br />
              <span>Smarter Learning.</span>
            </h1>

            <p>
              Experience clearer online classes with AI-powered
              noise filtering and intelligent voice enhancement.
              Focus on learning, not background noise.
            </p>

            <div className="hero-buttons">
              <Link to="/register" className="primary-button">
                Get Started
              </Link>

              <Link to="/login" className="secondary-button">
                Join a Meeting
              </Link>
            </div>

            <div className="hero-status">
              <span className="status-dot"></span>
              Intelligent Audio. Better Communication.
            </div>
          </div>

          <div className="preview-card">
            <div className="preview-header">
              <span>● LIVE SESSION</span>
              <span>ClassClarity AI</span>
            </div>

            <div className="preview-video">
              <div className="avatar">🎙️</div>
              <h3>Crystal Clear Audio</h3>
              <p>AI-Enhanced Learning Experience</p>
            </div>

            <div className="audio-panel">
              <div>
                <strong>AI Noise Filtering</strong>
                <p>Unwanted background noise reduction</p>
              </div>

              <span className="active-label">ACTIVE</span>
            </div>

            <div className="audio-panel">
              <div>
                <strong>Voice Enhancement</strong>
                <p>Improved speech clarity</p>
              </div>

              <span className="active-label">ACTIVE</span>
            </div>
          </div>
        </section>

        <section className="features-section">
          <div className="section-heading">
            <span className="badge">OUR FEATURES</span>

            <h2>
              Everything You Need for Clearer Communication
            </h2>

            <p>
              Powerful meeting features combined with
              intelligent AI audio technology.
            </p>
          </div>

          <div className="feature-grid">
            <FeatureCard
              icon="🎙️"
              title="AI Noise Filtering"
              description="Reduce unwanted background noise for distraction-free communication."
            />

            <FeatureCard
              icon="🔊"
              title="Voice Clarity"
              description="Enhance speech quality for a clearer listening experience."
            />

            <FeatureCard
              icon="📹"
              title="Video Meetings"
              description="Connect with teachers and classmates through online meetings."
            />

            <FeatureCard
              icon="💬"
              title="Live Chat"
              description="Share messages and communicate during live sessions."
            />
          </div>
        </section>
      </main>

      <footer>
        <p>
          © 2026 ClassClarity AI | Clear Sound. Smarter Learning.
        </p>
      </footer>
    </>
  );
}

export default Home;
