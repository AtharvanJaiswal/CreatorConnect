'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MAX_VOICE_NOTE_SECONDS, formatAudioDuration } from '../../lib/messaging-utils';
import { AuthButton } from '../auth/AuthButton';

export interface VoiceRecorderBarProps {
  onSendVoiceNote: (file: File, durationSeconds: number) => Promise<void> | void;
  onDiscard: () => void;
}

const WAVEFORM_BAR_HEIGHTS = [8, 18, 11, 22, 13, 19, 9, 16, 12, 20, 10, 15];

export function VoiceRecorderBar({ onSendVoiceNote, onDiscard }: VoiceRecorderBarProps) {
  const [recording, setRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const elapsedRef = useRef(0);

  const cleanupMedia = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // Ignore stop errors during teardown
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    const startRecording = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function' ||
        typeof MediaRecorder === 'undefined'
      ) {
        setErrorMsg('Voice recording is not supported in this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };
        recorder.start(250);
        recorderRef.current = recorder;
        setRecording(true);
      } catch {
        if (active) {
          setErrorMsg('Microphone permission denied. Allow mic access to send voice notes.');
        }
      }
    };

    void startRecording();

    return () => {
      active = false;
      cleanupMedia();
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        elapsedRef.current = next;
        if (next >= MAX_VOICE_NOTE_SECONDS) {
          clearInterval(interval);
          try {
            recorderRef.current?.stop();
          } catch {
            // Ignore stop error at cap
          }
          setRecording(false);
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [recording]);

  const handleSend = async () => {
    if (sending) return;
    setSending(true);
    try {
      const recorder = recorderRef.current;
      const mimeType = recorder?.mimeType || 'audio/webm';
      if (recorder && recorder.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          recorder.onstop = () => resolve();
          recorder.stop();
        });
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      const blob = new Blob(chunksRef.current, { type: mimeType });
      const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
      const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: mimeType });
      await onSendVoiceNote(file, Math.max(1, elapsedRef.current || elapsedSeconds));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload voice note.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-[#14110F] text-white rounded-[18px] p-4 space-y-3 border border-[#14110F]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-full bg-[#D8483C] ${recording ? 'animate-pulse' : ''}`}
          />
          <span className="font-mono text-[14px] font-bold">
            {formatAudioDuration(elapsedSeconds)}
          </span>
        </div>

        <div className="flex items-center gap-1 h-6" aria-hidden="true">
          {WAVEFORM_BAR_HEIGHTS.map((height, idx) => (
            <span
              key={idx}
              style={{ height: `${height}px` }}
              className="w-[3.5px] rounded-full bg-[#FFD64A] inline-block"
            />
          ))}
        </div>

        <span className="text-[11px] font-bold text-white/70">
          Max {formatAudioDuration(MAX_VOICE_NOTE_SECONDS)}
        </span>
      </div>

      {errorMsg ? (
        <div className="text-[12px] text-[#FFB6C8] font-semibold">{errorMsg}</div>
      ) : (
        <div className="text-[11.5px] text-white/75">
          Recording live audio waveform in Opus / M4A before direct upload.
        </div>
      )}

      <div className="flex items-center gap-2.5">
        <AuthButton
          type="button"
          variant="outline"
          size="sm"
          disabled={sending}
          onClick={() => {
            cleanupMedia();
            onDiscard();
          }}
        >
          Discard
        </AuthButton>
        <AuthButton
          type="button"
          variant="primary"
          size="sm"
          className="flex-1"
          loading={sending}
          disabled={Boolean(errorMsg)}
          onClick={() => void handleSend()}
        >
          Send Voice Note →
        </AuthButton>
      </div>
    </div>
  );
}
