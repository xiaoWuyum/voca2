import { useCallback, useRef, useState } from 'react';

const ASR_WS_URL = import.meta.env.VITE_ASR_WS_URL || 'ws://127.0.0.1:8787/ws/asr';

const sendJsonIfOpen = (socket: WebSocket | null, payload: unknown) => {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
};

const sendBlobIfOpen = async (socket: WebSocket, blob: Blob) => {
  if (blob.size === 0 || socket.readyState !== WebSocket.OPEN) return;
  const buffer = await blob.arrayBuffer();
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(buffer);
  }
};

interface AsrMessage {
  type: 'ready' | 'partial' | 'final' | 'error';
  text?: string;
  message?: string;
}

export function useAsrSpeech(language = 'en-US') {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const baseTranscriptRef = useRef('');

  const stopListening = useCallback(() => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;

    sendJsonIfOpen(socketRef.current, { type: 'stop' });

    setIsListening(false);
  }, []);

  const startListening = useCallback(async () => {
    if (isListening) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser does not support microphone capture.');
      return;
    }

    setError(null);
    baseTranscriptRef.current = transcript.trim();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const socket = new WebSocket(ASR_WS_URL);
      socketRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'start', language }));
        const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          void sendBlobIfOpen(socket, event.data);
        };

        recorder.onerror = () => {
          setError('Recording failed. Check microphone permission and try again.');
          stopListening();
        };

        recorder.start(250);
        setIsListening(true);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as AsrMessage;
          if ((message.type === 'partial' || message.type === 'final') && message.text) {
            const base = baseTranscriptRef.current;
            setTranscript(base ? `${base} ${message.text}` : message.text);
          }
          if (message.type === 'error') {
            setError(message.message || 'ASR service returned an error.');
          }
        } catch {
          // Ignore non-JSON diagnostics from the ASR server.
        }
      };

      socket.onerror = () => {
        setError(`Cannot connect to ASR server at ${ASR_WS_URL}. Start server-go first or switch to manual input.`);
        stopListening();
      };

      socket.onclose = () => {
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        socketRef.current = null;
        setIsListening(false);
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start microphone capture.');
      stopListening();
    }
  }, [isListening, language, stopListening, transcript]);

  const resetSpeech = useCallback(() => {
    setTranscript('');
    setError(null);
    baseTranscriptRef.current = '';
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    isListening,
    transcript,
    error,
    startListening,
    stopListening,
    resetSpeech,
    clearError,
  };
}
