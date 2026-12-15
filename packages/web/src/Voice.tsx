import { useCallback, useEffect, useRef, useState } from 'react';
import { useRoom } from './room';

const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

/** Mesh voice chat: one WebRTC connection per other player, signaling relayed by the server. */
export function Voice() {
  const { socket, room, session } = useRoom();
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [peerCount, setPeerCount] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const peers = useRef(new Map<string, RTCPeerConnection>());
  const chain = useRef(new Map<string, Promise<void>>());
  const local = useRef<MediaStream | null>(null);
  const audios = useRef<HTMLDivElement>(null);

  const secure = window.isSecureContext;

  const closePeer = useCallback((id: string) => {
    peers.current.get(id)?.close();
    peers.current.delete(id);
    chain.current.delete(id);
    audios.current?.querySelector(`[data-peer="${id}"]`)?.remove();
    setPeerCount(peers.current.size);
  }, []);

  const signal = useCallback((to: string, data: unknown) => socket?.emit('voice-signal', { to, data }), [socket]);

  const makePeer = useCallback(
    (id: string): RTCPeerConnection => {
      const pc = new RTCPeerConnection(ICE);
      local.current?.getTracks().forEach((t) => pc.addTrack(t, local.current!));
      pc.onicecandidate = (e) => e.candidate && signal(id, { candidate: e.candidate.toJSON() });
      pc.ontrack = (e) => {
        let el = audios.current?.querySelector<HTMLAudioElement>(`[data-peer="${id}"]`);
        if (!el) {
          el = document.createElement('audio');
          el.dataset.peer = id;
          el.autoplay = true;
          el.setAttribute('playsinline', '');
          audios.current?.appendChild(el);
        }
        el.srcObject = e.streams[0] ?? null;
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') closePeer(id);
      };
      peers.current.set(id, pc);
      setPeerCount(peers.current.size);
      return pc;
    },
    [closePeer, signal],
  );

  const handle = useCallback(
    async (from: string, data: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) => {
      const pc = peers.current.get(from) ?? makePeer(from);
      if (data.sdp) {
        await pc.setRemoteDescription(data.sdp);
        if (data.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          signal(from, { sdp: pc.localDescription });
        }
      } else if (data.candidate) {
        await pc.addIceCandidate(data.candidate).catch(() => {});
      }
    },
    [makePeer, signal],
  );

  useEffect(() => {
    if (!socket || !on) return;
    const onSignal = ({ from, data }: { from: string; data: any }) => {
      // Handle each peer's messages in order (an ICE candidate must not overtake its offer).
      const prev = chain.current.get(from) ?? Promise.resolve();
      chain.current.set(from, prev.then(() => handle(from, data)).catch(() => {}));
    };
    const onLeft = ({ id }: { id: string }) => closePeer(id);
    socket.on('voice-signal', onSignal);
    socket.on('voice-peer-left', onLeft);
    return () => {
      socket.off('voice-signal', onSignal);
      socket.off('voice-peer-left', onLeft);
    };
  }, [socket, on, handle, closePeer]);

  const leave = useCallback(() => {
    socket?.emit('voice-leave');
    [...peers.current.keys()].forEach(closePeer);
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    setOn(false);
    setMuted(false);
  }, [socket, closePeer]);

  useEffect(() => () => leave(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const join = async () => {
    setProblem(null);
    if (!secure) return setProblem('Voice needs HTTPS (or localhost) so the browser will allow the microphone.');
    try {
      local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return setProblem('Could not use the microphone. Check the browser permission.');
    }
    setOn(true);
    socket?.emit('voice-join', {}, async (res: { ok: boolean; peers?: string[] }) => {
      if (!res?.ok) return;
      // The newcomer calls everyone already in voice.
      for (const id of res.peers ?? []) {
        const pc = makePeer(id);
        await pc.setLocalDescription(await pc.createOffer());
        signal(id, { sdp: pc.localDescription });
      }
    });
  };

  const toggleMute = () => {
    const next = !muted;
    local.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  if (!room || !session) return null;
  return (
    <div className="voice">
      <div ref={audios} />
      {on ? (
        <div className="row">
          <button onClick={toggleMute}>{muted ? 'Unmute' : 'Mute'}</button>
          <button onClick={leave}>Leave voice</button>
          <span className="muted">{peerCount} connected</span>
        </div>
      ) : (
        <button onClick={() => void join()}>Join voice chat</button>
      )}
      {problem && <p className="muted">{problem}</p>}
    </div>
  );
}
