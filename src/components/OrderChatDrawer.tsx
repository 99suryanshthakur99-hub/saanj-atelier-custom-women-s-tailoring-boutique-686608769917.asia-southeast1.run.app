import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Send, X } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageToDataUrl } from '../lib/media';
import type { OrderChatMessage, TailoringOrder, UserRole } from '../types/atelier';
import { ResilientImage } from './ResilientImage';

interface OrderChatDrawerProps {
  order: TailoringOrder;
  activeRole: UserRole;
  currentUserName: string;
  isSignedIn: boolean;
  onClose: () => void;
  onZoomImage: (src: string, caption: string) => void;
}

const QUICK_PROMPTS: Record<UserRole, string[]> = {
  customer: [
    'Can we add 1 inch inner seam margin?',
    'Please confirm front neck depth before cutting.',
    'Sharing a close-up reference of the fabric border.',
  ],
  tailor: [
    'Could you double-check your armhole and sleeve length?',
    'Fabric pre-wash is complete; ready to cut today.',
    'Sharing stitch progress photo for your approval.',
  ],
};

export function OrderChatDrawer({
  order,
  activeRole,
  currentUserName,
  isSignedIn,
  onClose,
  onZoomImage,
}: OrderChatDrawerProps) {
  const [messages, setMessages] = useState<OrderChatMessage[]>([]);
  const [text, setText] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<{ fileName: string; dataUrl: string } | null>(null);
  const [participants, setParticipants] = useState<Array<{ role: UserRole; name: string }>>([]);
  const [typingLabel, setTypingLabel] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const senderName =
    activeRole === 'tailor' ? `${currentUserName || 'Meera'} (Tailor)` : currentUserName || order.customerName;

  function mergeMessages(incoming: OrderChatMessage[]) {
    setMessages((prev) => {
      const byId = new Map<string, OrderChatMessage>();
      for (const m of prev) byId.set(m.id, m);
      for (const m of incoming) byId.set(m.id, m);
      return Array.from(byId.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    });
  }

  // 1. Real-time WebSocket connection for instant per-order room messaging + presence
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/order-chat`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            orderId: order.id,
            role: activeRole,
            name: senderName,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as {
            type?: string;
            orderId?: string;
            messages?: OrderChatMessage[];
            message?: OrderChatMessage;
            participants?: Array<{ role: UserRole; name: string }>;
            isTyping?: boolean;
            name?: string;
            role?: UserRole;
          };
          if (payload.orderId !== order.id) return;

          if (payload.type === 'room:init' && Array.isArray(payload.messages)) {
            mergeMessages(payload.messages);
            if (Array.isArray(payload.participants)) {
              setParticipants(payload.participants);
            }
          } else if (payload.type === 'chat:message' && payload.message) {
            mergeMessages([payload.message]);
          } else if (payload.type === 'room:presence' && Array.isArray(payload.participants)) {
            setParticipants(payload.participants);
          } else if (payload.type === 'chat:typing') {
            setTypingLabel(payload.isTyping ? `${payload.name || 'Atelier'} is typing...` : null);
          }
        } catch {
          // Ignore invalid socket messages
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [order.id, activeRole, senderName]);

  // 2. Firestore persistence listener for signed-in real orders
  useEffect(() => {
    if (!isSignedIn || order.isDemo || !auth.currentUser?.uid) return;
    const msgPath = `orders/${order.id}/messages`;
    const q = query(collection(db, msgPath), orderBy('createdAt', 'asc'), limit(80));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs: OrderChatMessage[] = snapshot.docs.map((d) => {
          const raw = d.data() as {
            orderId: string;
            senderId: string;
            senderName: string;
            senderRole: UserRole;
            text: string;
            photoUrl?: string;
            photoDataUrl?: string;
            createdAt?: Timestamp;
          };
          return {
            id: d.id,
            orderId: raw.orderId,
            senderId: raw.senderId,
            senderName: raw.senderName,
            senderRole: raw.senderRole,
            text: raw.text,
            photoUrl: raw.photoUrl,
            photoDataUrl: raw.photoDataUrl,
            createdAt: raw.createdAt?.toDate ? raw.createdAt.toDate().toISOString() : new Date().toISOString(),
          };
        });
        mergeMessages(docs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, msgPath);
      }
    );
    return unsubscribe;
  }, [isSignedIn, order.id, order.isDemo]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingLabel]);

  function notifyTyping(isTyping: boolean) {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:typing', isTyping }));
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageToDataUrl(file, 560, 0.7);
      setPendingPhoto({ fileName: compressed.fileName, dataUrl: compressed.dataUrl });
    } catch {
      // Ignore invalid photo
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSend(e?: React.FormEvent, quickText?: string) {
    if (e) e.preventDefault();
    const messageText = (quickText ?? text).trim();
    if (!messageText && !pendingPhoto) return;

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const senderId = auth.currentUser?.uid || `guest-${activeRole}`;
    const photoDataUrl = pendingPhoto?.dataUrl;

    setText('');
    setPendingPhoto(null);
    notifyTyping(false);

    // Broadcast instantly via WebSocket server (optimistic & room broadcast)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'chat:send',
          id: msgId,
          senderId,
          text: messageText,
          ...(photoDataUrl ? { photoDataUrl } : {}),
        })
      );
    } else {
      mergeMessages([
        {
          id: msgId,
          orderId: order.id,
          senderId,
          senderName,
          senderRole: activeRole,
          text: messageText,
          ...(photoDataUrl ? { photoDataUrl } : {}),
          createdAt: new Date().toISOString(),
        },
      ]);
    }

    // Persist to Firestore subcollection for signed-in real orders
    if (isSignedIn && !order.isDemo && auth.currentUser?.uid) {
      const msgPath = `orders/${order.id}/messages`;
      try {
        await setDoc(doc(db, msgPath, msgId), {
          orderId: order.id,
          senderId: auth.currentUser.uid,
          senderName: senderName.slice(0, 100),
          senderRole: activeRole,
          text: messageText.slice(0, 1500),
          ...(photoDataUrl ? { photoDataUrl } : {}),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `${msgPath}/${msgId}`);
      }
    }
  }

  const otherRoleActive = participants.some((p) => p.role !== activeRole);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Order ${order.orderNumber} Chat`}
    >
      <div className="bg-[#FAF9F6] w-full max-w-lg h-full flex flex-col border-l border-[#E7E2D8]">
        {/* Header */}
        <div className="bg-white px-5 py-4 border-b border-[#E7E2D8] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-xl font-semibold text-[#1F1C19] truncate">
              Order {order.orderNumber} Consultation
            </h3>
            <p className="text-xs text-[#6B635B] truncate">
              {order.garmentCategory} ·{' '}
              {activeRole === 'tailor' ? order.customerName : order.tailorName || 'Ragini Boutique Tailor'}
              {wsConnected ? (otherRoleActive ? ' · Both in room' : ' · Live room connected') : ' · Reconnecting'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B635B] hover:text-[#1F1C19] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="font-display text-lg text-[#1F1C19] mb-1">Start your fitting conversation</p>
              <p className="text-xs text-[#6B635B] max-w-xs mx-auto leading-relaxed">
                Discuss neckline details, share fabric close-ups, or clarify any body measurement with your tailor in real time.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderRole === activeRole;
              const imgSrc = msg.photoDataUrl || msg.photoUrl;
              return (
                <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-2 text-[11px] text-[#6B635B] mb-1 px-1">
                    <span className="font-medium text-[#1F1C19]/80">{msg.senderName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isMine
                        ? 'bg-[#7C2D3B] text-white rounded-br-sm'
                        : 'bg-white border border-[#E7E2D8] text-[#1F1C19] rounded-bl-sm'
                    }`}
                  >
                    {imgSrc && (
                      <button
                        type="button"
                        onClick={() => onZoomImage(imgSrc, `${msg.senderName} — Reference Photo`)}
                        className="block mb-2 rounded-xl overflow-hidden border border-black/10 max-w-[220px] cursor-pointer"
                      >
                        <ResilientImage src={imgSrc} alt="Chat design reference" className="w-full h-36 object-cover" />
                      </button>
                    )}
                    {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                  </div>
                </div>
              );
            })
          )}

          {typingLabel && (
            <p className="text-xs text-[#6B635B] italic px-1">{typingLabel}</p>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Quick Prompts */}
        <div className="px-4 py-2 bg-white border-t border-[#E7E2D8] flex items-center gap-2 overflow-x-auto">
          {QUICK_PROMPTS[activeRole].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void handleSend(undefined, prompt)}
              className="shrink-0 whitespace-nowrap text-xs px-3 py-1.5 rounded-lg bg-[#F3EFE8] text-[#1F1C19] hover:bg-[#E7E2D8] transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Pending Photo Preview */}
        {pendingPhoto && (
          <div className="px-4 pt-3 bg-white flex items-center gap-3">
            <div className="w-14 h-14 rounded-lg overflow-hidden border border-[#E7E2D8] shrink-0">
              <ResilientImage src={pendingPhoto.dataUrl} alt={pendingPhoto.fileName} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[#1F1C19] truncate">{pendingPhoto.fileName}</p>
              <p className="text-[11px] text-[#6B635B]">Ready to send in order chat</p>
            </div>
            <button
              type="button"
              onClick={() => setPendingPhoto(null)}
              aria-label="Remove attached photo"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#6B635B] hover:bg-[#F3EFE8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => void handleSend(e)}
          className="p-4 bg-white border-t border-[#E7E2D8] pb-safe flex items-center gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileSelect(e)}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileSelect(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploadingPhoto}
            onClick={() => fileInputRef.current?.click()}
            title="Send photo from gallery"
            aria-label="Attach photo from gallery"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E7E2D8] text-[#6B635B] hover:text-[#1F1C19] hover:bg-[#F3EFE8] transition-colors cursor-pointer shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={uploadingPhoto}
            onClick={() => cameraInputRef.current?.click()}
            title="Capture photo with camera"
            aria-label="Capture reference photo"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E7E2D8] text-[#6B635B] hover:text-[#1F1C19] hover:bg-[#F3EFE8] transition-colors cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={text}
            maxLength={1500}
            onChange={(e) => {
              setText(e.target.value);
              notifyTyping(true);
              if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
              typingTimeoutRef.current = window.setTimeout(() => notifyTyping(false), 1200);
            }}
            placeholder="Message about neckline, fabric, or fit..."
            className="flex-1 h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm text-[#1F1C19] focus:outline-none focus:border-[#7C2D3B]"
          />

          <button
            type="submit"
            disabled={!text.trim() && !pendingPhoto}
            aria-label="Send message"
            className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-[#63222E] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
