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
} from "lucide-react";

import { io } from "socket.io-client";
import api from "../services/api";
import RemoteVideo from "../components/RemoteVideo";

const SOCKET_URL = "http://localhost:5000";

function MeetingRoom() {
  const { meetingId } = useParams();
  const navigate = useNavigate();

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const socketRef = useRef(null);

  // Store peer connections
  const peersRef = useRef({});

  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);

  const [mediaError, setMediaError] = useState("");
  const [remoteStreams, setRemoteStreams] = useState([]);

  const user = JSON.parse(
    localStorage.getItem("user") || "{}"
  );

  const isHost =
    meeting?.host?._id === user.id ||
    meeting?.host === user.id;

  // Fetch meeting details
  useEffect(() => {
    const fetchMeeting = async () => {
      try {
        const response = await api.get(
          `/meetings/${meetingId}`
        );

        setMeeting(response.data.meeting);
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to load meeting."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchMeeting();
  }, [meetingId]);

  // Create peer connection
  const createPeer = (remoteSocketId, initiator) => {
    if (peersRef.current[remoteSocketId]) {
      return peersRef.current[remoteSocketId];
    }

    const peer = new RTCPeerConnection({
      iceServers: [
        {
          urls: "stun:stun.l.google.com:19302",
        },
      ],
    });

    peersRef.current[remoteSocketId] = peer;

    // Add local audio and video
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        peer.addTrack(track, streamRef.current);
      });
    }

    // ICE candidates
    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socketRef.current?.emit("signal", {
          to: remoteSocketId,
          signal: {
            type: "ice",
            candidate: event.candidate,
          },
        });
      }
    };

    // Remote media received
    peer.ontrack = (event) => {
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
            name: "Participant",
          },
        ];
      });
    };

    // Connection status
    peer.onconnectionstatechange = () => {
      if (
        peer.connectionState === "failed" ||
        peer.connectionState === "closed"
      ) {
        removePeer(remoteSocketId);
      }
    };

    // New user creates offer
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
        .catch((error) => {
          console.error("Offer error:", error);
        });
    }

    return peer;
  };

  // Remove disconnected participant
  const removePeer = (socketId) => {
    const peer = peersRef.current[socketId];

    if (peer) {
      peer.close();
      delete peersRef.current[socketId];
    }

    setRemoteStreams((previous) =>
      previous.filter((item) => item.socketId !== socketId)
    );
  };

  // Handle incoming WebRTC signals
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
        }
      }

      if (signal.type === "ice") {
        if (peer.remoteDescription) {
          await peer.addIceCandidate(
            new RTCIceCandidate(signal.candidate)
          );
        }
      }
    } catch (error) {
      console.error("Signal handling error:", error);
    }
  };

  // Connect Socket.IO
  const connectSocket = () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setError("Please login again.");
      return;
    }

    const socket = io(SOCKET_URL, {
      auth: {
        token,
      },
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("Socket connected:", socket.id);

      socket.emit("join-room", meetingId);
    });

    // Existing users
    socket.on("existing-peers", (peers) => {
      peers.forEach((peer) => {
        createPeer(peer.socketId, true);
      });
    });

    // A new user joined
    socket.on("peer-joined", ({ socketId }) => {
      createPeer(socketId, false);
    });

    // Signaling
    socket.on("signal", handleSignal);

    // Participant left
    socket.on("peer-left", ({ socketId }) => {
      removePeer(socketId);
    });

    socket.on("room-error", (message) => {
      setError(message);
    });

    socket.on("connect_error", (error) => {
      setError(error.message || "Socket connection failed");
    });
  };

  // Start camera and microphone
  const startMedia = async () => {
    try {
      setMediaError("");

      const stream =
        await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      setCameraOn(true);
      setMicOn(true);

      // Connect signaling after media is ready
      connectSocket();
    } catch (error) {
      console.error(error);

      setMediaError(
        "Camera or microphone access denied. Please allow permissions."
      );
    }
  };

  // Toggle camera
  const toggleCamera = () => {
    const tracks = streamRef.current?.getVideoTracks();

    if (!tracks?.length) return;

    const next = !cameraOn;

    tracks.forEach((track) => {
      track.enabled = next;
    });

    setCameraOn(next);
  };

  // Toggle microphone
  const toggleMic = () => {
    const tracks = streamRef.current?.getAudioTracks();

    if (!tracks?.length) return;

    const next = !micOn;

    tracks.forEach((track) => {
      track.enabled = next;
    });

    setMicOn(next);
  };

  // Cleanup all connections
  const stopMedia = () => {
    socketRef.current?.emit("leave-room");
    socketRef.current?.disconnect();

    socketRef.current = null;

    Object.values(peersRef.current).forEach((peer) => {
      peer.close();
    });

    peersRef.current = {};

    streamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });

    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setRemoteStreams([]);
    setCameraOn(false);
    setMicOn(false);
  };

  // Leave or end meeting
  const handleLeaveMeeting = async () => {
    try {
      if (isHost) {
        await api.patch(
          `/meetings/${meetingId}/end`
        );
      }
    } catch (error) {
      console.error("End meeting error:", error);
    }

    stopMedia();
    navigate("/dashboard");
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();

      Object.values(peersRef.current).forEach((peer) => {
        peer.close();
      });

      streamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
    };
  }, []);

  if (loading) {
    return (
      <div className="meeting-state">
        <LoaderCircle size={35} />
        <h2>Loading Meeting...</h2>
      </div>
    );
  }

  if (!meeting || error) {
    return (
      <div className="meeting-state">
        <h2>Meeting Unavailable</h2>
        <p>{error}</p>

        <button onClick={() => navigate("/dashboard")}>
          Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="meeting-page">
      <header className="meeting-header">
        <div className="meeting-brand">
          <Video size={28} />

          <div>
            <h2>AI Classroom</h2>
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

        {mediaError && (
          <div className="meeting-error">
            {mediaError}
          </div>
        )}

        {error && (
          <div className="meeting-error">
            {error}
          </div>
        )}

        <div className="meeting-grid">
          {/* Local Video */}
          <div className="video-card">
            {cameraOn ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="local-video"
              />
            ) : (
              <div className="video-placeholder">
                <div className="avatar-circle">
                  <Users size={42} />
                </div>

                <h3>Your Camera Preview</h3>
                <p>Camera is off</p>
              </div>
            )}

            <span className="video-name">
              {user.name || "You"}
            </span>
          </div>

          {/* Remote Participants */}
          {remoteStreams.map((participant) => (
            <RemoteVideo
              key={participant.socketId}
              stream={participant.stream}
              name={participant.name}
            />
          ))}

          {/* Waiting placeholder */}
          {remoteStreams.length === 0 && (
            <div className="video-card waiting-card">
              <div className="avatar-circle">
                <Users size={42} />
              </div>

              <h2>Waiting for participants</h2>

              <p>
                Share your meeting code with other participants.
              </p>
            </div>
          )}
        </div>

        <div className="meeting-controls">
          {!streamRef.current ? (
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
            </>
          )}

          <button
            className="control-button leave-button"
            onClick={handleLeaveMeeting}
          >
            <PhoneOff size={20} />
            {isHost ? "End Meeting" : "Leave Meeting"}
          </button>
        </div>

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