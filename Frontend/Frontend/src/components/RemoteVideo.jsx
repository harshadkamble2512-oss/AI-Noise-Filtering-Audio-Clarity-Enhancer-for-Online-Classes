import { useEffect, useRef } from "react";

function RemoteVideo({ stream, name, isHost }) {
  const videoRef = useRef(null);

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

  return (
    <div className="video-card remote-video-card">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="remote-video"
      />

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
