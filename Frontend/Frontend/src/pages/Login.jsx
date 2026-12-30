
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import api from "../services/api";
import { GoogleLogin } from "@react-oauth/google";

function Login() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  function handleChange(event) {
    setForm({
      ...form,
      [event.target.name]: event.target.value,
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await api.post("/auth/login", form);

      localStorage.setItem("token", response.data.token);
      localStorage.setItem(
        "user",
        JSON.stringify(response.data.user)
      );

      sessionStorage.setItem(
        "loginSuccess",
        "Login Successfully! Welcome to ClassClarity AI."
      );

      navigate("/dashboard");
    } catch (error) {
      setError(
        error.response?.data?.message ||
          "Login failed. Check your backend connection."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSuccess(response) {
    setError("");

    try {
      const result = await api.post("/auth/google", {
        credential: response.credential,
      });

      localStorage.setItem("token", result.data.token);

      localStorage.setItem(
        "user",
        JSON.stringify(result.data.user)
      );

      sessionStorage.setItem(
        "loginSuccess",
        "Login Successfully! Welcome to ClassClarity AI."
      );

      navigate("/dashboard");
    } catch (error) {
      setError(
        error.response?.data?.message ||
          "Google Login failed. Please try again."
      );
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
       <Link to="/" className="logo">
  <img
    src="/classclarity-logo.svg"
    alt="ClassClarity AI"
    className="logo-image"
  />
  <span>ClassClarity AI</span>
</Link>

        <h1>Welcome Back</h1>

        <p>Sign in to continue to your classroom.</p>

        <form onSubmit={handleSubmit}>
          <label>Email Address</label>

          <input
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder="Enter your email"
            required
          />

          <label>Password</label>

          <input
            type="password"
            name="password"
            value={form.password}
            onChange={handleChange}
            placeholder="Enter your password"
            required
          />

          {error && (
            <p className="error-message">{error}</p>
          )}

          {success && (
            <p className="success-message">{success}</p>
          )}

          <button
            type="submit"
            className="primary-button full-width"
            disabled={loading}
          >
            {loading ? "Signing In..." : "Login"}
          </button>
        </form>

        <div className="google-login-section">
          <p>OR</p>

          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => {
              setError("Google Login Failed. Please try again.");
            }}
          />
        </div>

        <p className="auth-footer">
          Don't have an account?{" "}
          <Link to="/register">Register</Link>
        </p>
      </div>
    </div>
  );
}

export default Login;
