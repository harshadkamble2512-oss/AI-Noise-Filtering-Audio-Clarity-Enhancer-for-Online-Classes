import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  LayoutDashboard,
  Users,
  LoaderCircle,
  Sparkles,
  MonitorUp,
} from "lucide-react";

import { io } from "socket.io-client";
import api from "../services/api";
import RemoteVideo from "../components/RemoteVideo";
import { createLiveNoiseFilter } from "../hooks/useLiveNoiseFilter";

const SOCKET_URL = "http://localhost:5000";

function MeetingRoom() {
  const { meetingId } = useParams();
  const navigate = useNavigate();

  // Local preview <video>. This element is ALWAYS rendered (never unmounted).
  const videoRef = useRef(null);

  // Original camera and microphone
  const cameraStreamRef = useRef(null);

  // Stream sent to WebRTC participants
  const streamRef = useRef(null);

  // AI audio processor
  const noiseFilterRef = useRef(null);

  const socketRef = useRef(null);
  const peersRef = useRef({});
  const screenTrackRef = useRef(null);

  // ICE candidates that arrive before the remote description is set
  const pendingCandidatesRef = useRef({});

  const [meeting, setMeeting] = useState(null);
  const [meetingDuration, setMeetingDuration] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [cameraOn, setCameraOn] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [mediaStarted, setMediaStarted] = useState(false);

  const [aiFilterOn, setAiFilterOn] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(false);

  const [mediaError, setMediaError] = useState("");
  const [remoteStreams, setRemoteStreams] = useState([]);

  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const isHost =
    meeting?.host?._id === user.id || meeting?.host === user.id;
    console.log("Host Check:", { meetingHost: meeting?.host, loggedInUser: user, isHost });

 
// ---------------------------------------------------------------
// Fetch meeting details
// ---------------------------------------------------------------
useEffect(() => {
  const fetchMeeting = async () => {
    try {
      const response = await api.get(`/meetings/${meetingId}`);
      setMeeting(response.data.meeting);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load meeting."
      );
    } finally {
      setLoading(false);
    }
  };

  fetchMeeting();
}, [meetingId]);


// Meeting Duration Timer
useEffect(() => {
  if (!meeting?.createdAt) return;

  const updateDuration = () => {
    const startTime = new Date(meeting.createdAt).getTime();
    const elapsed = Math.floor((Date.now() - startTime) / 1000);

    setMeetingDuration(Math.max(0, elapsed));
  };

  updateDuration();

  const timer = setInterval(updateDuration, 1000);

  return () => clearInterval(timer);
}, [meeting?.createdAt]);



  // ---------------------------------------------------------------
  // Attach local camera preview (the ONLY place srcObject is set)
  //
  // Runs after loading finishes (so the <video> exists in the DOM)
  // and after media has started.
  // ---------------------------------------------------------------
  useEffect(() => {
  const video = videoRef.current;
  const stream = cameraStreamRef.current;

  if (!mediaStarted || !video || !stream) return;

  const videoTracks = stream.getVideoTracks();

  if (videoTracks.length === 0) {
    video.srcObject = null;
    setCameraOn(false);
    return;
  }

  if (video.srcObject !== stream) {
    video.srcObject = stream;
  }

  video.play().catch((err) => {
    if (err.name !== "AbortError") {
      console.error("Camera preview error:", err);
    }
  });
}, [mediaStarted, loading]);

  // ---------------------------------------------------------------
  // WebRTC
  // ---------------------------------------------------------------
  const removePeer = (socketId) => {
    const peer = peersRef.current[socketId];

    if (peer) {
      peer.close();
      delete peersRef.current[socketId];
    }

    delete pendingCandidatesRef.current[socketId];

    setRemoteStreams((previous) =>
      previous.filter((item) => item.socketId !== socketId)
    );
  };

  const createPeer = (
  remoteSocketId,
  initiator,
  remoteName,
  remoteUserId,
  remoteAvatar
) => {
    if (peersRef.current[remoteSocketId]) {
      return peersRef.current[remoteSocketId];
    }

    const peer = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    peersRef.current[remoteSocketId] = peer;

    // Send camera video + (AI-filtered) audio
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        peer.addTrack(track, streamRef.current);
        console.log("SENDING TRACK:", {
  kind: track.kind,
  enabled: track.enabled,
  muted: track.muted,
  readyState: track.readyState,
});
      });
    }

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socketRef.current?.emit("signal", {
          to: remoteSocketId,
          signal: { type: "ice", candidate: event.candidate },
        });
      }
    };

   peer.ontrack = (event) => {
  const track = event.track;

  console.log("REMOTE TRACK RECEIVED:", {
    remoteSocketId,
    kind: track.kind,
    id: track.id,
    readyState: track.readyState,
    muted: track.muted,
    enabled: track.enabled,
  });

  track.onmute = () => {
    console.warn("REMOTE TRACK MUTED:", remoteSocketId, track.kind);
  };

  track.onunmute = () => {
    console.log("REMOTE TRACK UNMUTED:", remoteSocketId, track.kind);
  };

  track.onended = () => {
    console.error("REMOTE TRACK ENDED:", remoteSocketId, track.kind);
  };

  const stream = event.streams[0];

  setRemoteStreams((previous) => {
    const exists = previous.some(
      (item) => item.socketId === remoteSocketId
    );

    if (exists) {
      return previous.map((item) =>
        item.socketId === remoteSocketId
          ? { ...item, stream }
          : item
      );
    }

    return [
      ...previous,
      {
        socketId: remoteSocketId,
        stream,
        name: remoteName || "Participant",
        userId: remoteUserId,
        avatar: remoteAvatar || "",
      },
    ];
  });
};
    peer.onconnectionstatechange = () => {
      console.log("PEER CONNECTION:", {
  state: peer.connectionState,
  iceState: peer.iceConnectionState,
  signalingState: peer.signalingState,
});
      if (
        peer.connectionState === "failed" ||
        peer.connectionState === "closed"
      ) {
        removePeer(remoteSocketId);
      }
    };

    if (initiator) {
      peer
        .createOffer()
        .then((offer) => peer.setLocalDescription(offer))
        .then(() => {
          socketRef.current?.emit("signal", {
            to: remoteSocketId,
            signal: {
              type: "offer",
              description: peer.localDescription,
            },
          });
        })
        .catch((err) => console.error("Offer error:", err));
    }

    return peer;
  };

  const flushPendingCandidates = async (socketId, peer) => {
    const queued = pendingCandidatesRef.current[socketId] || [];
    pendingCandidatesRef.current[socketId] = [];

    for (const candidate of queued) {
      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error("Queued ICE error:", err);
      }
    }
  };

  const handleSignal = async ({ from, signal }) => {
    try {
      let peer = peersRef.current[from];

      if (!peer) {
        peer = createPeer(from, false);
      }

      if (signal.type === "offer") {
        await peer.setRemoteDescription(
          new RTCSessionDescription(signal.description)
        );

        await flushPendingCandidates(from, peer);

        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);

        socketRef.current?.emit("signal", {
          to: from,
          signal: {
            type: "answer",
            description: peer.localDescription,
          },
        });
      }

      if (signal.type === "answer") {
        if (peer.signalingState === "have-local-offer") {
          await peer.setRemoteDescription(
            new RTCSessionDescription(signal.description)
          );

          await flushPendingCandidates(from, peer);
        }
      }

      if (signal.type === "ice") {
        if (peer.remoteDescription) {
          await peer.addIceCandidate(
            new RTCIceCandidate(signal.candidate)
          );
        } else {
          if (!pendingCandidatesRef.current[from]) {
            pendingCandidatesRef.current[from] = [];
          }
          pendingCandidatesRef.current[from].push(signal.candidate);
        }
      }
    } catch (err) {
      console.error("Signal handling error:", err);
    }
  };

  // ---------------------------------------------------------------
  // Socket.IO
  // ---------------------------------------------------------------
  const connectSocket = () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setError("Please login again.");
      return;
    }

    // Avoid duplicate connections
    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    const socket = io(SOCKET_URL, { auth: { token } });

    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("Socket connected:", socket.id);
      socket.emit("join-room", meetingId);
    });

    socket.on("connect_error", (error) => {
  console.log("SOCKET CONNECTION ERROR:", error.message);
});

   socket.on("existing-peers", (peers) => {
  peers.forEach((peer) => {
    createPeer(
      peer.socketId,
      true,
      peer.name,
      peer.userId,
      peer.avatar
    );
  });
});

socket.on("peer-joined", ({ socketId, name, userId, avatar }) => {
  console.log("PEER JOINED EVENT RECEIVED:", name, socketId);
  createPeer(socketId, false, name, userId, avatar);
});

    socket.on("peer-left", ({ socketId }) => {
  console.log("PEER LEFT EVENT RECEIVED:", socketId);
  removePeer(socketId);
});
socket.on("participant-camera-state", ({ socketId, cameraOn }) => {
  setRemoteStreams((previous) =>
    previous.map((participant) =>
      participant.socketId === socketId
        ? { ...participant, cameraOn }
        : participant
    )
  );
});
socket.on("signal", handleSignal);

   
socket.on("meeting-ended", async () => {
  alert("The host has ended the meeting.");

  await stopMedia();

  navigate("/dashboard");
});


socket.on("receive-message", (message) => {
  setChatMessages((previous) => [...previous, message]);
});

    socket.on("room-error", (message) => {
      setError(message);
    });

    socket.on("connect_error", (err) => {
      setError(err.message || "Socket connection failed");
    });
  };

  // ---------------------------------------------------------------
  // Media
  // ---------------------------------------------------------------
  const startMedia = async () => {
    try {
      setMediaError("");

     if (!navigator.mediaDevices?.getUserMedia) {
  throw new Error(
    "Camera and microphone are not supported by this browser."
  );
}

let cameraStream = new MediaStream();

try {
  const audioStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
  });

  cameraStream.addTrack(audioStream.getAudioTracks()[0]);

} catch (audioError) {
  throw new Error("Microphone access denied.");
}

try {
  const videoStream = await navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: 640 },
      height: { ideal: 480 },
    },
  });

  cameraStream.addTrack(videoStream.getVideoTracks()[0]);

} catch (videoError) {
  console.warn("Camera unavailable. Continuing with microphone only.");
  setCameraOn(false);
  setMediaError("Camera unavailable. Microphone is working.");
}

      cameraStreamRef.current = cameraStream;

      const originalAudioTrack = cameraStream.getAudioTracks()[0];

      if (!originalAudioTrack) {
        throw new Error("Microphone track not found.");
      }

      let outgoingAudioTrack = originalAudioTrack;

      // Try to connect the AI noise filter
      try {
        const audioInputStream = new MediaStream([originalAudioTrack]);
        const filter = await createLiveNoiseFilter(audioInputStream);

        noiseFilterRef.current = filter;
        outgoingAudioTrack = filter.track;

        setAiAvailable(true);
        setAiFilterOn(true);
      } catch (aiError) {
        console.error("AI filter connection failed:", aiError);

        noiseFilterRef.current = null;
        setAiAvailable(false);
        setAiFilterOn(false);

        setMediaError(
          "Live AI filter unavailable. Using original microphone."
        );
      }
// Outgoing WebRTC stream
streamRef.current = new MediaStream([
  ...cameraStream.getTracks().filter(
    (track) => track.kind === "video"
  ),
  outgoingAudioTrack,
]);

// Update media states
const hasVideo = cameraStream.getVideoTracks().length > 0;

setCameraOn(hasVideo);
setMicOn(true);
setMediaStarted(true);

// Connect meeting signaling after media is ready
connectSocket();

    } catch (err) {
      console.error("Media error:", err);

      cameraStreamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });

      cameraStreamRef.current = null;

      setMediaError(
        "Camera or microphone access denied. Please allow permissions."
      );
    }
  };

  const toggleCamera = () => {
  const tracks = cameraStreamRef.current?.getVideoTracks();

  if (!tracks?.length) {
    setCameraOn(false);
    setMediaError("Camera is unavailable. Microphone is still working.");
    return;
  }

  const next = !cameraOn;

  tracks.forEach((track) => {
    track.enabled = next;
  });

  setCameraOn(next);
  socketRef.current?.emit("camera-state", {
  cameraOn: next,
});
  setMediaError("");
};

const sendChatMessage = () => {
  const message = chatInput.trim();

  if (!message || !socketRef.current?.connected) return;

  socketRef.current.emit("send-message", {
    message,
  });

  setChatInput("");
};

  
const toggleMic = () => {
  const originalAudioTrack =
    cameraStreamRef.current?.getAudioTracks()[0];

  const outgoingAudioTrack =
    streamRef.current?.getAudioTracks()[0];

  if (!originalAudioTrack || !outgoingAudioTrack) {
    setMediaError("Microphone track is unavailable.");
    return;
  }

  const next = !micOn;

  // Control original microphone
  originalAudioTrack.enabled = next;

  // Control AI-filtered outgoing audio
  outgoingAudioTrack.enabled = next;

  setMicOn(next);
  setMediaError("");
};


  const toggleAiFilter = () => {
    if (!noiseFilterRef.current) {
      setMediaError("AI noise filter is not connected.");
      return;
    }

    const next = !aiFilterOn;

    noiseFilterRef.current.setEnabled(next);

    setAiFilterOn(next);
    setMediaError("");
  };

  const stopMedia = async () => {
    socketRef.current?.emit("leave-room");
    socketRef.current?.disconnect();
    socketRef.current = null;

    Object.values(peersRef.current).forEach((peer) => peer.close());
    peersRef.current = {};
    pendingCandidatesRef.current = {};

    if (noiseFilterRef.current) {
      try {
        await noiseFilterRef.current.close();
      } catch (err) {
        console.error("AI cleanup error:", err);
      }

      noiseFilterRef.current = null;
    }

    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setRemoteStreams([]);
    setCameraOn(false);
    setMicOn(false);
    setMediaStarted(false);
    setAiAvailable(false);
    setAiFilterOn(false);
  };

 const startScreenShare = async () => {
  try {
    const screenStream =
      await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

    const screenTrack = screenStream.getVideoTracks()[0];
    screenTrackRef.current = screenTrack;

    const restoreActions = [];

    for (const [remoteSocketId, peer] of Object.entries(peersRef.current)) {
      let sender = peer.getSenders().find(
        (item) => item.track?.kind === "video"
      );

      if (sender) {
        const cameraTrack =
          streamRef.current?.getVideoTracks()[0] || null;

        await sender.replaceTrack(screenTrack);

        restoreActions.push(async () => {
          await sender.replaceTrack(cameraTrack);
        });
      } else {
        sender = peer.addTrack(screenTrack, screenStream);

        restoreActions.push(async () => {
          await sender.replaceTrack(null);
        });

        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);

        socketRef.current?.emit("signal", {
          to: remoteSocketId,
          signal: {
            type: "offer",
            description: peer.localDescription,
          },
        });
      }
    }

    screenTrack.onended = async () => {
      for (const restore of restoreActions) {
        try {
          await restore();
        } catch (error) {
          console.error("Screen restore error:", error);
        }
      }

      screenTrackRef.current = null;
      setIsScreenSharing(false);
    };

    setIsScreenSharing(true);

  } catch (error) {
    console.error("Screen sharing error:", error);
  }
};

 const handleLeaveMeeting = async () => {
  alert("END MEETING BUTTON CLICKED");
  console.log("IS HOST:", isHost);
  console.log("SOCKET CONNECTED:", socketRef.current?.connected);
  console.log("MEETING CODE:", meeting?.meetingCode);

  if (isHost) {
    socketRef.current?.emit("end-meeting", meeting.meetingCode);
  } else {
    socketRef.current?.emit("leave-room");
  }

  await stopMedia();
  navigate("/dashboard");
};

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();

      Object.values(peersRef.current).forEach((peer) => peer.close());

      if (noiseFilterRef.current) {
        noiseFilterRef.current.close().catch(console.error);
      }

      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);


const formatDuration = (seconds) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  return [hours, minutes, remainingSeconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
};


  // ---------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------
  if (loading) {
    return (
      <div className="meeting-state">
        <LoaderCircle size={35} />
        <h2>Loading Meeting...</h2>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="meeting-state">
        <h2>Meeting Unavailable</h2>
        <p>{error}</p>

        <button onClick={() => navigate("/dashboard")}>Dashboard</button>
      </div>
    );
  }

  return (
    <div className="meeting-page">
      <header className="meeting-header">
        <div className="meeting-brand">
          <Video size={28} />

          <div>
            <h2>ClassClarity AI</h2>
            <p>{meeting.title}</p>
            <small>Meeting ID: {meeting.meetingCode}</small>
          </div>
        </div>

        <button
          className="dashboard-nav-button"
          onClick={() => navigate("/dashboard")}
        >
          <LayoutDashboard size={18} />
          Dashboard
        </button>
      </header>

      <main className="meeting-main">
        <div className="meeting-heading">
          <h1>Online Classroom</h1>
          <p>Connect with participants in real-time.</p>
        </div>

        {error && <div className="meeting-error">{error}</div>}

        <div className="meeting-duration">
  <span>Meeting Duration</span>
  <strong>{formatDuration(meetingDuration)}</strong>
</div>
        <div className="meeting-grid">
          {/* Local Video: <video> is always mounted, only hidden when off */}
          <div className="video-card">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="local-video"
              style={{
                display: cameraOn ? "block" : "none",
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: "scaleX(-1)",
              }}
            />

            {!cameraOn && (
              <div className="video-placeholder">
                <div className="avatar-circle">
  {user.avatar ? (
    <img
      src={user.avatar}
      alt={`${user.name} avatar`}
      className="user-avatar-image"
    />
  ) : (
    <span>
      {user.name
        ?.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase() || "U"}
    </span>
  )}
</div>

                <h3>Your Camera Preview</h3>
                <p>Camera is off</p>
              </div>
            )}

            <span className="video-name">{user.name || "You"}</span>
            {isHost && (
  <span className="host-badge">
    HOST
  </span>
)}
          </div>

          {/* Remote Participants */}
          {remoteStreams.map((participant) => (
            <RemoteVideo
              key={participant.socketId}
              stream={participant.stream}
              name={participant.name}
              avatar={participant.avatar}
              cameraOn={participant.cameraOn}
              isHost={
  String(participant.userId) ===
  String(meeting?.host?._id || meeting?.host)
}
            />
          ))}

          {/* Waiting placeholder */}
          {remoteStreams.length === 0 && (
            <div className="video-card waiting-card">
              <div className="avatar-circle">
                <Users size={42} />
              </div>

              <h2>Waiting for participants</h2>

              <p>Share your meeting code with other participants.</p>
            </div>
          )}
        </div>

        {/* Meeting Controls */}
        <div className="meeting-controls">
          {!mediaStarted ? (
            <button
              className="control-button start-button"
              onClick={startMedia}
            >
              <Video size={20} />
              Start Camera & Mic
            </button>
          ) : (
            <>
              <button
                className={`control-button ${
                  cameraOn ? "active-control" : "off-control"
                }`}
                onClick={toggleCamera}
              >
                {cameraOn ? <Video /> : <VideoOff />}
                {cameraOn ? "Camera On" : "Camera Off"}
              </button>

              <button
                className={`control-button ${
                  micOn ? "active-control" : "off-control"
                }`}
                onClick={toggleMic}
              >
                {micOn ? <Mic /> : <MicOff />}
                {micOn ? "Mic On" : "Mic Off"}
              </button>

              <button
                className={`control-button ${
                  aiFilterOn ? "active-control" : "off-control"
                }`}
                onClick={toggleAiFilter}
                disabled={!aiAvailable}
                title={
                  aiAvailable
                    ? "Toggle AI Noise Filter"
                    : "AI filter unavailable"
                }
              >
                <Sparkles size={20} />
                {aiFilterOn ? "AI Filter ON" : "AI Filter OFF"}
              </button>
            </>
          )}

          <button
            className="control-button"
            onClick={startScreenShare}
            disabled={isScreenSharing}
          >
            <MonitorUp size={20} />
            {isScreenSharing ? "Sharing Screen" : "Share Screen"}
          </button>

          <button
            className="control-button leave-button"
            onClick={handleLeaveMeeting}
          >
            <PhoneOff size={20} />
            {isHost ? "End Meeting" : "Leave Meeting"}
          </button>
        </div>

        {/* Live Meeting Chat */}
<div className="meeting-chat">
  <h3>Live Meeting Chat</h3>

  <div className="chat-messages">
    {chatMessages.map((chat) => (
      <div key={chat.id} className="chat-message">
        <strong>{chat.name}</strong>
        <p>{chat.message}</p>
        <small>
          {new Date(chat.time).toLocaleTimeString()}
        </small>
      </div>
    ))}
  </div>

  <form
    className="chat-input-area"
    onSubmit={(e) => {
      e.preventDefault();
      sendChatMessage();
    }}
  >
    <input
      type="text"
      value={chatInput}
      onChange={(e) => setChatInput(e.target.value)}
      placeholder="Type your message..."
    />

    <button type="submit">
      Send
    </button>
  </form>
</div>

        {/* AI Filter Status */}
        {mediaStarted && (
          <div className="meeting-information">
            <h3>
              <Sparkles size={18} /> AI Noise Filtering
            </h3>

            <p>
              <strong>Status:</strong>{" "}
              {aiAvailable
                ? aiFilterOn
                  ? "AI Noise Filter Active"
                  : "Original microphone audio"
                : "AI Filter Unavailable"}
            </p>

            <p>
              <strong>Audio:</strong>{" "}
              {aiAvailable
                ? "Microphone connected to AI processing"
                : "Using original microphone"}
            </p>
          </div>
        )}

        <div className="meeting-information">
          <h3>Meeting Information</h3>

          <p>
            <strong>Title:</strong> {meeting.title}
          </p>

          <p>
            <strong>Meeting Code:</strong> {meeting.meetingCode}
          </p>

          <p>
            <strong>Status:</strong> {meeting.status}
          </p>

          <p>
            <strong>Connected Participants:</strong>{" "}
            {remoteStreams.length + 1}
          </p>
        </div>
      </main>
    </div>
  );
}

export default MeetingRoom;