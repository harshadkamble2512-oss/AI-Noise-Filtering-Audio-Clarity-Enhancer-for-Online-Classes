function RemoteVideo({ stream, name }) {
  return (
    <div className="video-card remote-video-card">
      <video
        autoPlay
        playsInline
        ref={(video) => {
          if (video && video.srcObject !== stream) {
            video.srcObject = stream;
          }
        }}
        className="remote-video"
      />

      <span className="video-name">
        {name || "Participant"}
      </span>
    </div>
  );
}

export default RemoteVideo;