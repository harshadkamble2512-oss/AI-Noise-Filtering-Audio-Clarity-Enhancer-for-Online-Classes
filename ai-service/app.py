
import io
import subprocess
import tempfile
import asyncio
from pathlib import Path

import numpy as np
import soundfile as sf
import torch

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    HTTPException,
    WebSocket,
    WebSocketDisconnect
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from df.enhance import init_df, enhance
from deepfilter_stream import DeepFilterModel


# --------------------------------------------------
# FastAPI Application
# --------------------------------------------------

app = FastAPI(
    title="ClassClarity AI Audio Enhancement API",
    description="File and live audio noise filtering",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# --------------------------------------------------
# Batch Audio Enhancement Model
# --------------------------------------------------

print("Loading DeepFilterNet3 batch model...")

model, df_state, _ = init_df()
model.eval()

MODEL_SAMPLE_RATE = df_state.sr()

print("Batch AI Model Loaded!")
print("Sample Rate:", MODEL_SAMPLE_RATE)


# --------------------------------------------------
# Live Streaming Model
# --------------------------------------------------

print("Loading DeepFilterNet streaming model...")

streaming_model = DeepFilterModel(
    intra_op_num_threads=2,
    inter_op_num_threads=1
)

print("Streaming AI Model Loaded!")
print("Streaming Sample Rate:", streaming_model.sample_rate)


# --------------------------------------------------
# Home Route
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "ClassClarity AI API is running",
        "file_enhancement": True,
        "live_streaming": True
    }


# --------------------------------------------------
# Health Check
# --------------------------------------------------

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "batch_model": "DeepFilterNet3",
        "streaming_model": "DeepFilterNet",
        "sample_rate": streaming_model.sample_rate
    }


# --------------------------------------------------
# Existing File Enhancement API
# --------------------------------------------------

@app.post("/enhance-audio")
async def enhance_audio(file: UploadFile = File(...)):

    try:
        contents = await file.read()

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded audio file is empty."
            )

        if len(contents) > 20 * 1024 * 1024:
            raise HTTPException(
                status_code=400,
                detail="File size must be less than 20 MB."
            )

        original_name = file.filename or "audio.m4a"
        extension = Path(original_name).suffix.lower()

        allowed_formats = [
            ".m4a", ".mp3", ".wav",
            ".aac", ".ogg", ".flac"
        ]

        if extension not in allowed_formats:
            raise HTTPException(
                status_code=400,
                detail="Unsupported audio format."
            )

        with tempfile.TemporaryDirectory() as temp_dir:

            input_path = Path(temp_dir) / f"input{extension}"
            output_path = Path(temp_dir) / "converted.wav"

            input_path.write_bytes(contents)

            result = subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-hide_banner",
                    "-loglevel", "error",
                    "-i", str(input_path),
                    "-vn",
                    "-ac", "1",
                    "-ar", str(MODEL_SAMPLE_RATE),
                    "-c:a", "pcm_s16le",
                    str(output_path)
                ],
                capture_output=True,
                text=True,
                timeout=60
            )

            if result.returncode != 0:
                raise HTTPException(
                    status_code=400,
                    detail="Audio conversion failed: "
                    + result.stderr[:500]
                )

            if (
                not output_path.exists()
                or output_path.stat().st_size <= 44
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Converted audio file is empty."
                )

            audio, sample_rate = sf.read(
                str(output_path),
                dtype="float32"
            )

        if audio.size == 0:
            raise HTTPException(
                status_code=400,
                detail="No audio samples found."
            )

        if audio.ndim > 1:
            audio = np.mean(audio, axis=1)

        audio = np.ascontiguousarray(
            audio,
            dtype=np.float32
        )

        audio_tensor = torch.from_numpy(
            audio
        ).unsqueeze(0)

        with torch.inference_mode():
            enhanced = enhance(
                model,
                df_state,
                audio_tensor,
                pad=True
            )

        enhanced_audio = np.asarray(
            enhanced.squeeze().cpu().numpy(),
            dtype=np.float32
        )

        output_buffer = io.BytesIO()

        sf.write(
            output_buffer,
            enhanced_audio,
            sample_rate,
            format="WAV",
            subtype="PCM_16"
        )

        output_buffer.seek(0)

        return StreamingResponse(
            iter([output_buffer.getvalue()]),
            media_type="audio/wav",
            headers={
                "Content-Disposition":
                'attachment; filename="enhanced_audio.wav"'
            }
        )

    except HTTPException:
        raise

    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=400,
            detail="Audio conversion timed out."
        )

    except Exception as error:
        print("Audio enhancement error:", repr(error))

        raise HTTPException(
            status_code=500,
            detail=f"Audio enhancement failed: {str(error)}"
        )


# --------------------------------------------------
# LIVE AI NOISE FILTERING - WEBSOCKET
# --------------------------------------------------



@app.websocket("/ws/noise-filter")
async def noise_filter_websocket(websocket: WebSocket):

    await websocket.accept()

    denoiser = None
    connection_closed = False

    try:
        config = await websocket.receive_json()

        if config.get("type") != "config":
            await websocket.close(code=1008)
            return

        sample_rate = int(config.get("sample_rate", 48000))

        if not 8000 <= sample_rate <= 96000:
            await websocket.close(code=1008)
            return

        denoiser = streaming_model.new_stream()

        print("Live audio connection started:", sample_rate)

        while True:
            audio_bytes = await websocket.receive_bytes()

            if not audio_bytes or len(audio_bytes) % 4 != 0:
                continue

            if len(audio_bytes) > sample_rate * 4:
                continue

            audio_samples = np.frombuffer(
                audio_bytes,
                dtype=np.float32
            ).copy()

            if not np.isfinite(audio_samples).all():
                continue

            enhanced_audio = await asyncio.to_thread(
                denoiser.process,
                audio_samples,
                sample_rate
            )

            if enhanced_audio.size > 0:
                try:
                    await websocket.send_bytes(
                        enhanced_audio.astype(np.float32).tobytes()
                    )
                except (WebSocketDisconnect, RuntimeError):
                    connection_closed = True
                    break

    except WebSocketDisconnect:
        connection_closed = True
        print("Live audio connection disconnected.")

    except Exception as error:
        print("WebSocket error:", repr(error))

    finally:
        if not connection_closed:
            try:
                await websocket.close()
            except RuntimeError:
                pass



# --------------------------------------------------
# Run:
# uvicorn app:app --host 0.0.0.0 --port 8000
# ---------------------------------------------------