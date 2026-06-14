import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

export function useSocket(repoId: string | null): Socket | null {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!repoId) return;

    const token = localStorage.getItem('devpulse_token');
    const socket = io('/', {
      auth: { token },
      transports: ['websocket'],
    });

    socket.on('connect', () => {
      socket.emit('join:repo', repoId);
    });

    socketRef.current = socket;

    return () => {
      socket.emit('leave:repo', repoId);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [repoId]);

  return socketRef.current;
}
