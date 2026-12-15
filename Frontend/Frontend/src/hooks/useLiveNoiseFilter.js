
const AI_WS_URL = "ws://localhost:8000/ws/noise-filter";

export async function createLiveNoiseFilter(inputStream) {
    let audioContext;
    let source;
    let worklet;
    let destination;
    let socket;

    try {
        // 1. Create Audio Context
        audioContext = new AudioContext();

        await audioContext.resume();

        // 2. Load AudioWorklet processor
        await audioContext.audioWorklet.addModule(
            "/noise-filter-worklet.js"
        );

        // 3. Connect to Python WebSocket
        socket = new WebSocket(AI_WS_URL);
        socket.binaryType = "arraybuffer";

        await new Promise((resolve, reject) => {
            socket.onopen = resolve;

            socket.onerror = () => {
                reject(new Error("AI WebSocket connection failed."));
            };

            socket.onclose = () => {
                reject(new Error("AI WebSocket connection closed."));
            };
        });

        // 4. Send actual browser sample rate
        socket.send(
            JSON.stringify({
                type: "config",
                sample_rate: audioContext.sampleRate
            })
        );

        // 5. Create audio nodes
        source = audioContext.createMediaStreamSource(inputStream);

        worklet = new AudioWorkletNode(
            audioContext,
            "noise-filter-processor",
            {
                numberOfInputs: 1,
                numberOfOutputs: 1,
                outputChannelCount: [1],
                channelCount: 1
            }
        );

        destination = audioContext.createMediaStreamDestination();

        // 6. Send microphone chunks to Python
        worklet.port.onmessage = (event) => {
            if (
                event.data.type === "audio" &&
                socket.readyState === WebSocket.OPEN
            ) {
                socket.send(event.data.buffer);
            }
        };

        // 7. Receive enhanced audio from Python
        socket.onmessage = (event) => {
            if (event.data instanceof ArrayBuffer) {
                worklet.port.postMessage(
                    {
                        type: "enhanced",
                        buffer: event.data
                    },
                    [event.data]
                );
            }
        };

        // 8. Connect audio pipeline
        source.connect(worklet);
        worklet.connect(destination);

        // 9. Get AI processed audio track
        const processedTrack =
            destination.stream.getAudioTracks()[0];

        if (!processedTrack) {
            throw new Error("Processed audio track was not created.");
        }

        console.log("Live AI Noise Filter Connected!");
        console.log("Audio Sample Rate:", audioContext.sampleRate);

        return {
            track: processedTrack,
            stream: destination.stream,

            setEnabled(enabled) {
                worklet.port.postMessage({
                    type: "set-enabled",
                    enabled
                });
            },

            async close() {
                socket.onmessage = null;
                socket.onopen = null;
                socket.onerror = null;
                socket.onclose = null;

                if (socket.readyState === WebSocket.OPEN) {
                    socket.close();
                }

                source.disconnect();
                worklet.disconnect();

                destination.stream.getTracks().forEach((track) => {
                    track.stop();
                });

                if (audioContext.state !== "closed") {
                    await audioContext.close();
                }
            }
        };

    } catch (error) {
        console.error("Live Noise Filter Error:", error);

        if (socket && socket.readyState < WebSocket.CLOSING) {
            socket.close();
        }

        if (source) {
            source.disconnect();
        }

        if (worklet) {
            worklet.disconnect();
        }

        if (destination) {
            destination.stream.getTracks().forEach((track) => {
                track.stop();
            });
        }

        if (audioContext && audioContext.state !== "closed") {
            await audioContext.close();
        }

        throw error;
    }
}
