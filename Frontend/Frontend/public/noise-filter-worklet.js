
class NoiseFilterProcessor extends AudioWorkletProcessor {
    constructor() {
        super();

        this.enabled = true;

        // Approximately 10 ms audio chunks
        this.chunkSize = Math.max(
            128,
            Math.round(sampleRate * 0.01)
        );

        this.inputBuffer = new Float32Array(this.chunkSize);
        this.inputOffset = 0;

        // Enhanced audio playback queue
        this.queue = [];
        this.queueOffset = 0;
        this.queuedSamples = 0;

        this.playing = false;
        this.maxQueueSamples = sampleRate * 2;

        this.port.onmessage = (event) => {
            const data = event.data;

            if (data.type === "set-enabled") {
                this.enabled = data.enabled;

                if (!this.enabled) {
                    this.queue = [];
                    this.queueOffset = 0;
                    this.queuedSamples = 0;
                    this.playing = false;
                }
            }

            if (data.type === "enhanced") {
                const audio = new Float32Array(data.buffer);

                if (audio.length > 0) {
                    this.queue.push(audio);
                    this.queuedSamples += audio.length;

                    // Prevent excessive playback delay
                    while (
                        this.queuedSamples > this.maxQueueSamples &&
                        this.queue.length > 0
                    ) {
                        const removed = this.queue.shift();

                        this.queuedSamples -= removed.length;
                        this.queueOffset = 0;
                    }

                    // Start after a small pre-buffer
                    if (this.queuedSamples >= 1024) {
                        this.playing = true;
                    }
                }
            }
        };
    }

    process(inputs, outputs) {
        const input = inputs[0];
        const output = outputs[0];

        if (!output || output.length === 0) {
            return true;
        }

        const inputChannel = input && input.length > 0
            ? input[0]
            : null;

        const outputLength = output[0].length;

        // AI filter OFF: pass original microphone audio
        if (!this.enabled) {
            for (let channel = 0; channel < output.length; channel++) {
                const source = input && input[channel]
                    ? input[channel]
                    : inputChannel;

                if (source) {
                    output[channel].set(source);
                } else {
                    output[channel].fill(0);
                }
            }

            return true;
        }

        // Send microphone audio to Python in small chunks
        if (inputChannel) {
            let offset = 0;

            while (offset < inputChannel.length) {
                const remaining =
                    this.chunkSize - this.inputOffset;

                const available =
                    inputChannel.length - offset;

                const count = Math.min(remaining, available);

                this.inputBuffer.set(
                    inputChannel.subarray(offset, offset + count),
                    this.inputOffset
                );

                this.inputOffset += count;
                offset += count;

                if (this.inputOffset >= this.chunkSize) {
                    const chunk = this.inputBuffer.slice();

                    this.port.postMessage(
                        {
                            type: "audio",
                            buffer: chunk.buffer
                        },
                        [chunk.buffer]
                    );

                    this.inputOffset = 0;
                }
            }
        }

        // Play enhanced audio returned by Python
        const rendered = new Float32Array(outputLength);

        if (this.playing) {
            let written = 0;

            while (
                written < outputLength &&
                this.queue.length > 0
            ) {
                const current = this.queue[0];

                const available =
                    current.length - this.queueOffset;

                const count = Math.min(
                    available,
                    outputLength - written
                );

                rendered.set(
                    current.subarray(
                        this.queueOffset,
                        this.queueOffset + count
                    ),
                    written
                );

                written += count;
                this.queueOffset += count;
                this.queuedSamples -= count;

                if (this.queueOffset >= current.length) {
                    this.queue.shift();
                    this.queueOffset = 0;
                }
            }

            if (written < outputLength) {
                // Wait for more enhanced audio
                this.playing = false;
            }
        }

        for (let channel = 0; channel < output.length; channel++) {
            output[channel].set(rendered);
        }

        return true;
    }
}

registerProcessor(
    "noise-filter-processor",
    NoiseFilterProcessor
);
