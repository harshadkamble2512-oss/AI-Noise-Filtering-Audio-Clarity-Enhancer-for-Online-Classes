
import { Link } from "react-router-dom";
import { AudioWaveform } from "lucide-react";

function Navbar() {
  return (
    <nav className="navbar">
      <Link to="/" className="logo">
        <AudioWaveform size={28} />
        <span>ClearWave AI</span>
      </Link>

      <div className="nav-links">
        <Link to="/">Home</Link>

        <Link to="/login">Login</Link>

        <Link to="/register" className="nav-button">
          Get Started
        </Link>
      </div>
    </nav>
  );
}

export default Navbar;
