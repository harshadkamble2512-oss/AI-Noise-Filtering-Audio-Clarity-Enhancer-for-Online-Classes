
import { useEffect, useRef, useState } from "react";

function RemoteVideo({ stream, name, isHost, avatar, cameraOn }) {
  const [isSpeaking, setIsSpeaking] = useState(false);

  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const audioContextRef = useRef(null);
  const animationFrameRef = useRef(null);

  // Separate Video Playback
  useEffect(() => {
    const video = videoRef.current;

    if (!video || !stream) return;

    const videoStream = new MediaStream(stream.getVideoTracks());

    video.srcObject = videoStream;

    video.play().catch((error) => {
      if (error.name !== "AbortError") {
        console.error("Remote video playback error:", error);
      }
    });

    return () => {
      video.pause();
      video.srcObject = null;
    };
  }, [stream]);

  // Separate Audio Playback
  useEffect(() => {
    const audio = audioRef.current;

    if (!audio || !stream) return;

    const audioTracks = stream.getAudioTracks();

    if (audioTracks.length === 0) {
      audio.srcObject = null;
      return;
    }

    const audioStream = new MediaStream(audioTracks);

    audio.srcObject = audioStream;

    audio.play().catch((error) => {
      if (error.name !== "AbortError") {
        console.error("Remote audio playback error:", error);
      }
    });

    return () => {
      audio.pause();
      audio.srcObject = null;
    };
  }, [stream]);

  // Speaking Detection
  useEffect(() => {
    if (!stream || stream.getAudioTracks().length === 0) {
      setIsSpeaking(false);
      return;
    }

    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();

    analyser.fftSize = 512;

    const audioStream = new MediaStream(stream.getAudioTracks());
    const source = audioContext.createMediaStreamSource(audioStream);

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
        muted
        className="remote-video"
        style={{
          display: cameraOn === false ? "none" : "block",
        }}
      />

      <audio
        ref={audioRef}
        autoPlay
        playsInline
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

      <span className="video-name">
        {name || "Participant"}
      </span>

      {isHost && (
        <span className="host-badge">
          HOST
        </span>
      )}
    </div>
  );
}

export default RemoteVideo;
