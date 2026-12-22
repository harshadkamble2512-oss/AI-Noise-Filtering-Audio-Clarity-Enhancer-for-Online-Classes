import { useEffect, useRef, useState } from "react";

function RemoteVideo({ stream, name, isHost, avatar, cameraOn }) {
    const [isSpeaking, setIsSpeaking] = useState(false);
  const videoRef = useRef(null);
  const audioContextRef = useRef(null);
  const animationFrameRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;

    if (!video || !stream) return;

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }

    video.play().catch((error) => {
      // AbortError is harmless (a reload interrupted play())
      if (error.name !== "AbortError") {
        console.error("Remote video playback error:", error);
      }
    });

    return () => {
      video.srcObject = null;
    };
  }, [stream]);

    useEffect(() => {
    if (!stream || stream.getAudioTracks().length === 0) {
      setIsSpeaking(false);
      return;
    }

    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();

    analyser.fftSize = 512;

    const source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);

    audioContextRef.current = audioContext;

    const data = new Uint8Array(analyser.fftSize);

    const detectVoice = () => {
      analyser.getByteTimeDomainData(data);

      let sum = 0;

      for (let i = 0; i < data.length; i++) {
        const value = (data[i] - 128) / 128;
        sum += value * value;
      }

      const volume = Math.sqrt(sum / data.length);

      setIsSpeaking(volume > 0.035);

      animationFrameRef.current =
        requestAnimationFrame(detectVoice);
    };

    detectVoice();

    return () => {
      cancelAnimationFrame(animationFrameRef.current);
      source.disconnect();
      audioContext.close();

      audioContextRef.current = null;
      animationFrameRef.current = null;
      setIsSpeaking(false);
    };
  }, [stream]);

  return (
    <div
  className={`video-card remote-video-card ${
    isSpeaking ? "active-speaker" : ""
  }`}
>
      <video
  ref={videoRef}
  autoPlay
  playsInline
  className="remote-video"
  style={{
    display: cameraOn === false ? "none" : "block",
  }}
/>

{cameraOn === false && (
  <div className="video-placeholder">
    <div className="avatar-circle">
      {avatar ? (
        <img
          src={avatar}
          alt={`${name} avatar`}
          className="user-avatar-image"
        />
      ) : (
        <span>
          {name
            ?.trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase() || "U"}
        </span>
      )}
    </div>
    <p>Camera is off</p>
  </div>
)}

      <span className="video-name">{name || "Participant"}</span>
      {isHost && (
  <span className="host-badge">
    HOST
  </span>
)}
    </div>
  );
}

export default RemoteVideo;
