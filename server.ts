import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import Stripe from 'stripe';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEPOSIT_PERCENT = 40;

const stripeSecretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const stripeWebhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

let firebaseWebApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
    firebaseWebApiKey = parsed.apiKey || '';
  }
} catch {
  firebaseWebApiKey = '';
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseBearerToken(authHeader?: string): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !firebaseWebApiKey) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId || !u?.email) return null;
    return {
      uid: u.localId,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

const VALID_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;
const VALID_CATEGORIES = new Set(['Kurti/Suit', 'Blouse', 'Lehenga', 'Dress', 'Trousers', 'Custom']);

interface SandboxReceipt {
  receiptId: string;
  orderId: string;
  orderNumber: string;
  paymentPlan: 'deposit' | 'full';
  paymentStatus: 'Deposit Paid' | 'Paid in Full';
  amountPaid: number;
  depositAmount: number;
  totalAmount: number;
  cardBrand: string;
  cardLast4: string;
  paidAt: string;
}

const sandboxReceipts = new Map<string, SandboxReceipt>();

// ── Real-Time Order Chat Room State (Authoritative In-Memory Server Cache) ──
interface ChatMessageRecord {
  id: string;
  orderId: string;
  senderId: string;
  senderName: string;
  senderRole: 'customer' | 'tailor';
  text: string;
  photoUrl?: string;
  photoDataUrl?: string;
  createdAt: string;
}

interface RoomClient {
  ws: WebSocket;
  orderId: string;
  role: 'customer' | 'tailor';
  name: string;
}

const initialRoomMessages: Record<string, ChatMessageRecord[]> = {
  'demo-ord-1042': [
    {
      id: 'msg-1042-1',
      orderId: 'demo-ord-1042',
      senderId: 'tailor-atelier',
      senderName: 'Meera (Head Tailor)',
      senderRole: 'tailor',
      text: 'Namaste Ananya! I reviewed your ivory chanderi kurti reference. Would you like delicate antique gold potli buttons along the placket?',
      createdAt: new Date(Date.now() - 1000 * 60 * 145).toISOString(),
    },
    {
      id: 'msg-1042-2',
      orderId: 'demo-ord-1042',
      senderId: 'demo-customer',
      senderName: 'Ananya Verma',
      senderRole: 'customer',
      text: 'Yes please! Six small ivory-and-gold potli buttons would look lovely. Also keeping the mulmul lining breathable for the afternoon reception.',
      createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    },
  ],
  'demo-ord-1043': [
    {
      id: 'msg-1043-1',
      orderId: 'demo-ord-1043',
      senderId: 'tailor-atelier',
      senderName: 'Meera (Head Tailor)',
      senderRole: 'tailor',
      text: 'Your garnet velvet bridal blouse quote of ₹1,350 is ready. Confirm with a 40% deposit (₹540) or full payment so we can begin velvet cutting today.',
      createdAt: new Date(Date.now() - 1000 * 60 * 80).toISOString(),
    },
  ],
  'demo-ord-1044': [
    {
      id: 'msg-1044-1',
      orderId: 'demo-ord-1044',
      senderId: 'demo-customer',
      senderName: 'Priya Nair',
      senderRole: 'customer',
      text: 'Could we keep a 2-inch inner seam allowance on the lehenga waistband just in case?',
      createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    },
    {
      id: 'msg-1044-2',
      orderId: 'demo-ord-1044',
      senderId: 'tailor-atelier',
      senderName: 'Meera (Head Tailor)',
      senderRole: 'tailor',
      text: 'Absolutely — we always add a clean concealed 2-inch margin with side zip and hook-and-eye finishing. Final press and quality check are underway now.',
      createdAt: new Date(Date.now() - 1000 * 60 * 210).toISOString(),
    },
  ],
};

const roomMessages = new Map<string, ChatMessageRecord[]>(
  Object.entries(initialRoomMessages).map(([k, v]) => [k, [...v]])
);
const roomClients = new Map<string, Set<RoomClient>>();

function isSafeChatPhotoUrl(val: unknown): val is string {
  if (typeof val !== 'string' || val.length === 0 || val.length > 300) return false;
  return val.startsWith('/src/assets/images/') || val.startsWith('https://');
}

function isSafeChatDataUrl(val: unknown): val is string {
  if (typeof val !== 'string' || val.length < 20 || val.length > 120000) return false;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
}

function broadcastToRoom(orderId: string, payload: unknown, exclude?: WebSocket) {
  const clients = roomClients.get(orderId);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const client of clients) {
    if (client.ws !== exclude && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function broadcastPresence(orderId: string) {
  const clients = roomClients.get(orderId);
  const participants = clients
    ? Array.from(clients).map((c) => ({ role: c.role, name: c.name }))
    : [];
  broadcastToRoom(orderId, { type: 'room:presence', orderId, participants });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Stripe Webhook must receive raw body BEFORE express.json()
  app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    if (!stripe || !stripeWebhookSecret) {
      res.status(400).json({ error: 'Stripe webhook not configured' });
      return;
    }
    const sig = req.headers['stripe-signature'];
    if (typeof sig !== 'string') {
      res.status(400).json({ error: 'Missing Stripe signature header' });
      return;
    }
    try {
      const event = stripe.webhooks.constructEvent(req.body, sig, stripeWebhookSecret);
      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        console.log('Verified Stripe checkout completion for order:', session.metadata?.orderId);
      }
      res.json({ received: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid signature';
      res.status(400).json({ error: `Webhook verification failed: ${message}` });
    }
  });

  app.use(express.json({ limit: '512kb' }));

  // ── Payment Gateway Configuration ─────────────────────────────────────────
  app.get('/api/payments/config', (_req, res) => {
    res.json({
      stripeConfigured: Boolean(stripe),
      currency: 'inr',
      depositPercent: DEPOSIT_PERCENT,
    });
  });

  // ── Create Stripe Checkout Session (or return Sandbox Session Spec) ───────
  app.post('/api/payments/create-checkout-session', async (req, res) => {
    try {
      const body = req.body as {
        orderId?: unknown;
        orderNumber?: unknown;
        garmentCategory?: unknown;
        totalAmount?: unknown;
        alreadyPaid?: unknown;
        paymentPlan?: unknown;
        customerEmail?: unknown;
        customerName?: unknown;
      };

      if (typeof body.orderId !== 'string' || !VALID_ID_RE.test(body.orderId)) {
        res.status(400).json({ error: 'Invalid orderId' });
        return;
      }
      if (typeof body.orderNumber !== 'string' || body.orderNumber.length < 3 || body.orderNumber.length > 32) {
        res.status(400).json({ error: 'Invalid orderNumber' });
        return;
      }
      if (typeof body.garmentCategory !== 'string' || !VALID_CATEGORIES.has(body.garmentCategory)) {
        res.status(400).json({ error: 'Invalid garment category' });
        return;
      }
      if (body.paymentPlan !== 'deposit' && body.paymentPlan !== 'full') {
        res.status(400).json({ error: 'paymentPlan must be deposit or full' });
        return;
      }

      const totalAmount = Number(body.totalAmount);
      const alreadyPaid = Math.max(0, Number(body.alreadyPaid) || 0);
      if (!Number.isFinite(totalAmount) || totalAmount < 100 || totalAmount > 500000) {
        res.status(400).json({ error: 'Total amount must be between ₹100 and ₹5,00,000' });
        return;
      }

      const remaining = Math.max(0, Math.round(totalAmount - alreadyPaid));
      if (remaining <= 0) {
        res.status(400).json({ error: 'Order is already paid in full' });
        return;
      }

      const depositAmount = Math.round((totalAmount * DEPOSIT_PERCENT) / 100);
      const chargeAmount =
        body.paymentPlan === 'deposit' && alreadyPaid === 0
          ? Math.min(depositAmount, remaining)
          : remaining;
      const chargeAmountCents = Math.round(chargeAmount * 100);

      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);

      if (stripe) {
        if (firebaseWebApiKey && !verifiedUser) {
          res.status(401).json({ error: 'Please sign in with Google before starting a live Stripe Checkout session.' });
          return;
        }
        let origin = `${req.protocol}://${req.get('host')}`;
        if (process.env.APP_URL) {
          try {
            const parsedUrl = new URL(process.env.APP_URL);
            if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
              origin = parsedUrl.origin;
            }
          } catch {
            // Fall back to request host origin
          }
        }

        const label =
          body.paymentPlan === 'deposit' && alreadyPaid === 0
            ? `${body.garmentCategory} — 40% Tailoring Deposit (${body.orderNumber})`
            : alreadyPaid > 0
              ? `${body.garmentCategory} — Remaining Balance (${body.orderNumber})`
              : `${body.garmentCategory} — Full Custom Tailoring (${body.orderNumber})`;

        const session = await stripe.checkout.sessions.create({
          mode: 'payment',
          customer_email:
            verifiedUser?.email ||
            (typeof body.customerEmail === 'string' && body.customerEmail.includes('@')
              ? body.customerEmail
              : undefined),
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: 'inr',
                unit_amount: chargeAmountCents,
                product_data: {
                  name: label,
                  description: `Ragini Boutique bespoke tailoring order ${body.orderNumber}`,
                },
              },
            },
          ],
          metadata: {
            orderId: body.orderId,
            orderNumber: body.orderNumber,
            paymentPlan: body.paymentPlan,
            totalAmount: String(totalAmount),
            alreadyPaid: String(alreadyPaid),
            depositAmount: String(depositAmount),
            uid: verifiedUser?.uid || 'guest',
          },
          success_url: `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}&orderId=${encodeURIComponent(body.orderId)}`,
          cancel_url: `${origin}/?payment=cancelled&orderId=${encodeURIComponent(body.orderId)}`,
        });

        res.json({
          mode: 'stripe',
          sessionId: session.id,
          url: session.url,
          chargeAmount,
          depositAmount,
          paymentPlan: body.paymentPlan,
        });
        return;
      }

      // Sandbox mode when STRIPE_SECRET_KEY is not configured in Secrets
      res.json({
        mode: 'sandbox',
        chargeAmount,
        depositAmount,
        remainingBalance: remaining,
        paymentPlan: body.paymentPlan,
      });
    } catch (err) {
      console.error('Checkout session error:', err);
      res.status(500).json({ error: 'Unable to initialize payment checkout session' });
    }
  });

  // ── Verify Live Stripe Session after Redirect Return ──────────────────────
  app.get('/api/payments/verify-session', async (req, res) => {
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId.trim() : '';
    const orderId = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';

    if (!sessionId || sessionId.length > 160 || !VALID_ID_RE.test(orderId)) {
      res.status(400).json({ error: 'Invalid session verification parameters' });
      return;
    }

    if (sandboxReceipts.has(sessionId)) {
      const receipt = sandboxReceipts.get(sessionId)!;
      if (receipt.orderId !== orderId) {
        res.status(403).json({ error: 'Receipt does not match order' });
        return;
      }
      res.json({ paid: true, mode: 'sandbox', ...receipt });
      return;
    }

    if (!stripe) {
      res.status(404).json({ error: 'Payment session not found' });
      return;
    }

    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.metadata?.orderId !== orderId) {
        res.status(403).json({ error: 'Session does not match requested order' });
        return;
      }
      const paid = session.payment_status === 'paid';
      const paidNow = Number(((session.amount_total || 0) / 100).toFixed(2));
      const alreadyPaid = Number(session.metadata?.alreadyPaid || 0);
      const totalAmount = Number(session.metadata?.totalAmount || paidNow);
      const depositAmount = Number(session.metadata?.depositAmount || paidNow);
      const newAmountPaid = Number((alreadyPaid + paidNow).toFixed(2));
      const isFull = newAmountPaid >= totalAmount - 0.01;

      res.json({
        paid,
        mode: 'stripe',
        receiptId: typeof session.payment_intent === 'string' ? session.payment_intent : session.id,
        orderId,
        paymentPlan: isFull ? 'full' : 'deposit',
        paymentStatus: isFull ? 'Paid in Full' : 'Deposit Paid',
        amountPaid: newAmountPaid,
        depositAmount,
      });
    } catch (err) {
      console.error('Stripe verify-session error:', err);
      res.status(500).json({ error: 'Failed to verify Stripe payment session' });
    }
  });

  // ── Server-Validated Stripe Test Sandbox Confirmation ─────────────────────
  app.post('/api/payments/sandbox-confirm', async (req, res) => {
    try {
      const body = req.body as {
        orderId?: unknown;
        orderNumber?: unknown;
        totalAmount?: unknown;
        alreadyPaid?: unknown;
        paymentPlan?: unknown;
        cardLast4?: unknown;
        cardBrand?: unknown;
        cardholderName?: unknown;
      };

      if (typeof body.orderId !== 'string' || !VALID_ID_RE.test(body.orderId)) {
        res.status(400).json({ error: 'Invalid orderId' });
        return;
      }
      if (typeof body.orderNumber !== 'string' || body.orderNumber.length < 3 || body.orderNumber.length > 32) {
        res.status(400).json({ error: 'Invalid orderNumber' });
        return;
      }
      if (body.paymentPlan !== 'deposit' && body.paymentPlan !== 'full') {
        res.status(400).json({ error: 'Invalid payment plan' });
        return;
      }
      if (typeof body.cardLast4 !== 'string' || !/^\d{4}$/.test(body.cardLast4)) {
        res.status(400).json({ error: 'Please provide a valid 16-digit test card number' });
        return;
      }
      if (typeof body.cardholderName !== 'string' || body.cardholderName.trim().length < 2) {
        res.status(400).json({ error: 'Please enter the cardholder name' });
        return;
      }

      const totalAmount = Number(body.totalAmount);
      const alreadyPaid = Math.max(0, Number(body.alreadyPaid) || 0);
      if (!Number.isFinite(totalAmount) || totalAmount < 100 || totalAmount > 500000) {
        res.status(400).json({ error: 'Invalid payment total (must be ₹100 – ₹5,00,000)' });
        return;
      }

      const remaining = Math.max(0, Math.round(totalAmount - alreadyPaid));
      if (remaining <= 0) {
        res.status(400).json({ error: 'Order is already paid in full' });
        return;
      }

      const depositAmount = Math.round((totalAmount * DEPOSIT_PERCENT) / 100);
      const chargeAmount =
        body.paymentPlan === 'deposit' && alreadyPaid === 0
          ? Math.min(depositAmount, remaining)
          : remaining;
      const newAmountPaid = Math.round(alreadyPaid + chargeAmount);
      const isFull = newAmountPaid >= totalAmount - 1;
      const receiptId = `pi_stripe_test_${crypto.randomBytes(8).toString('hex')}`;

      const receipt: SandboxReceipt = {
        receiptId,
        orderId: body.orderId,
        orderNumber: body.orderNumber,
        paymentPlan: isFull ? 'full' : 'deposit',
        paymentStatus: isFull ? 'Paid in Full' : 'Deposit Paid',
        amountPaid: newAmountPaid,
        depositAmount,
        totalAmount,
        cardBrand: typeof body.cardBrand === 'string' ? body.cardBrand.slice(0, 24) : 'Card',
        cardLast4: body.cardLast4,
        paidAt: new Date().toISOString(),
      };

      sandboxReceipts.set(receiptId, receipt);
      res.json({ paid: true, mode: 'sandbox', chargeAmount, ...receipt });
    } catch (err) {
      console.error('Sandbox payment error:', err);
      res.status(500).json({ error: 'Payment processing failed' });
    }
  });

  // ── Vite Middleware / Static Frontend Serving ─────────────────────────────
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);

  // ── Dedicated WebSocket Server for Per-Order Real-Time Chat ───────────────
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/ws/order-chat') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (ws) => {
    let activeClient: RoomClient | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        const type = msg.type;

        if (type === 'room:join') {
          const orderId = typeof msg.orderId === 'string' ? msg.orderId : '';
          const role = msg.role === 'tailor' ? 'tailor' : 'customer';
          const name = typeof msg.name === 'string' && msg.name.trim() ? msg.name.trim().slice(0, 100) : 'Guest';

          if (!VALID_ID_RE.test(orderId)) return;

          if (activeClient) {
            const oldSet = roomClients.get(activeClient.orderId);
            oldSet?.delete(activeClient);
            broadcastPresence(activeClient.orderId);
          }

          activeClient = { ws, orderId, role, name };
          if (!roomClients.has(orderId)) roomClients.set(orderId, new Set());
          roomClients.get(orderId)!.add(activeClient);

          const history = roomMessages.get(orderId) || [];
          const participants = Array.from(roomClients.get(orderId)!).map((c) => ({
            role: c.role,
            name: c.name,
          }));
          ws.send(JSON.stringify({ type: 'room:init', orderId, messages: history, participants }));
          broadcastPresence(orderId);
          return;
        }

        if (type === 'chat:send' && activeClient) {
          const orderId = activeClient.orderId;
          const id = typeof msg.id === 'string' && VALID_ID_RE.test(msg.id)
            ? msg.id
            : `msg-${crypto.randomBytes(6).toString('hex')}`;
          const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 1500) : '';
          const photoUrl = isSafeChatPhotoUrl(msg.photoUrl) ? msg.photoUrl : undefined;
          const photoDataUrl = isSafeChatDataUrl(msg.photoDataUrl) ? msg.photoDataUrl : undefined;

          if (!text && !photoUrl && !photoDataUrl) return;

          const list = roomMessages.get(orderId) || [];
          if (list.some((existing) => existing.id === id)) return; // Idempotent guard

          const record: ChatMessageRecord = {
            id,
            orderId,
            senderId: typeof msg.senderId === 'string' && VALID_ID_RE.test(msg.senderId)
              ? msg.senderId
              : activeClient.role,
            senderName: activeClient.name,
            senderRole: activeClient.role,
            text,
            ...(photoUrl ? { photoUrl } : {}),
            ...(photoDataUrl ? { photoDataUrl } : {}),
            createdAt: new Date().toISOString(),
          };

          list.push(record);
          if (list.length > 100) list.shift();
          roomMessages.set(orderId, list);

          broadcastToRoom(orderId, { type: 'chat:message', orderId, message: record });
          return;
        }

        if (type === 'chat:typing' && activeClient) {
          broadcastToRoom(
            activeClient.orderId,
            {
              type: 'chat:typing',
              orderId: activeClient.orderId,
              role: activeClient.role,
              name: activeClient.name,
              isTyping: Boolean(msg.isTyping),
            },
            ws
          );
        }
      } catch {
        // Ignore malformed socket frames safely
      }
    });

    ws.on('close', () => {
      if (activeClient) {
        const set = roomClients.get(activeClient.orderId);
        set?.delete(activeClient);
        broadcastPresence(activeClient.orderId);
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Ragini Boutique server running on http://localhost:${PORT}`);
  });
}

startServer();
