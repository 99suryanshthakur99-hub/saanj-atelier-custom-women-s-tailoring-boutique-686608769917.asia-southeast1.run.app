import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  PlusCircle,
  Ruler,
  Scissors,
  Store,
  User,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { CustomerOrdersView } from './components/CustomerOrdersView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImageLightbox } from './components/ImageLightbox';
import { NewOrderFlow, type NewOrderDraftPayload } from './components/NewOrderFlow';
import { OrderChatDrawer } from './components/OrderChatDrawer';
import { PaymentModal, type VerifiedPaymentResult } from './components/PaymentModal';
import { ProfileView } from './components/ProfileView';
import { SavedMeasurementsView } from './components/SavedMeasurementsView';
import { TailorDashboardView } from './components/TailorDashboardView';
import { TailorsDirectoryView } from './components/TailorsDirectoryView';
import type { TailorStorefrontPayload } from './components/TailorStorefrontEditor';
import {
  INITIAL_SAMPLE_ORDERS,
  INITIAL_SAMPLE_PROFILES,
  INITIAL_SAMPLE_TAILORS,
} from './data/sampleData';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  BASE_ESTIMATE_BY_CATEGORY,
  formatINR,
  type CustomerTab,
  type GarmentCategory,
  type MeasurementProfile,
  type OrderAttachment,
  type OrderStatus,
  type TailorBoutique,
  type TailoringOrder,
  type TailorReview,
  type TailorSampleProduct,
  type UserProfile,
  type UserRole,
} from './types/atelier';

const DEFAULT_GUEST_PROFILE: UserProfile = {
  uid: 'demo-customer',
  displayName: 'Ananya Verma',
  email: 'ananya.verma@example.in',
  phone: '+91 98450 23140',
  defaultAddress: 'Flat 402, Palm Grove Residency, Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038',
  preferredUnit: 'in',
};

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAdminAccount, setIsAdminAccount] = useState(false);
  const [activeRole, setActiveRole] = useState<UserRole>('customer');
  const [customerTab, setCustomerTab] = useState<CustomerTab>('tailors');
  const [tailorInitialSection, setTailorInitialSection] = useState<'orders' | 'storefront'>('orders');

  const [userProfile, setUserProfile] = useState<UserProfile>(DEFAULT_GUEST_PROFILE);
  const [demoOrders, setDemoOrders] = useState<TailoringOrder[]>(INITIAL_SAMPLE_ORDERS);
  const [cloudOrders, setCloudOrders] = useState<TailoringOrder[]>([]);
  const [assignedTailorOrders, setAssignedTailorOrders] = useState<TailoringOrder[]>([]);
  const [demoProfiles, setDemoProfiles] = useState<MeasurementProfile[]>(INITIAL_SAMPLE_PROFILES);
  const [cloudProfiles, setCloudProfiles] = useState<MeasurementProfile[]>([]);
  const [demoTailors, setDemoTailors] = useState<TailorBoutique[]>(INITIAL_SAMPLE_TAILORS);
  const [cloudTailors, setCloudTailors] = useState<TailorBoutique[]>([]);
  const [myCloudTailor, setMyCloudTailor] = useState<TailorBoutique | null>(null);
  const [hasSeededFirestore, setHasSeededFirestore] = useState(false);

  const [selectedTailorId, setSelectedTailorId] = useState<string | null>(
    INITIAL_SAMPLE_TAILORS[0]?.id || null
  );
  const [preselectedSample, setPreselectedSample] = useState<TailorSampleProduct | null>(null);
  const [preselectedProfile, setPreselectedProfile] = useState<MeasurementProfile | null>(null);
  const [activeChatOrderId, setActiveChatOrderId] = useState<string | null>(null);
  const [paymentModalState, setPaymentModalState] = useState<{
    order: TailoringOrder;
    totalAmount: number;
    initialPlan: 'deposit' | 'full';
  } | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; caption: string } | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const isSignedIn = Boolean(firebaseUser);
  const uid = firebaseUser?.uid || null;

  // Merge published cloud tailors + user's own storefront + realistic Indian boutique showcase
  const allTailors = useMemo(() => {
    const map = new Map<string, TailorBoutique>();
    for (const t of cloudTailors) {
      map.set(t.id, t);
    }
    if (myCloudTailor) {
      map.set(myCloudTailor.id, myCloudTailor);
    }
    for (const d of demoTailors) {
      if (!map.has(d.id)) {
        map.set(d.id, d);
      }
    }
    return Array.from(map.values());
  }, [cloudTailors, myCloudTailor, demoTailors]);

  const myStorefront = useMemo(() => {
    if (isSignedIn && uid) {
      return myCloudTailor || allTailors.find((t) => t.ownerId === uid) || null;
    }
    return demoTailors.find((t) => t.ownerId === 'demo-customer') || null;
  }, [isSignedIn, uid, myCloudTailor, allTailors, demoTailors]);

  const selectedTailor = useMemo(
    () => allTailors.find((t) => t.id === selectedTailorId) || allTailors.find((t) => t.isPublished) || null,
    [allTailors, selectedTailorId]
  );

  // Combine customer cloud orders + tailor-assigned cloud orders
  const mergedCloudOrders = useMemo(() => {
    const map = new Map<string, TailoringOrder>();
    for (const o of cloudOrders) map.set(o.id, o);
    for (const o of assignedTailorOrders) map.set(o.id, o);
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [cloudOrders, assignedTailorOrders]);

  // Merge cloud records with realistic sample orders so the boutique works immediately on load
  const allOrders = useMemo(() => {
    if (isSignedIn && mergedCloudOrders.length > 0) {
      return mergedCloudOrders;
    }
    return demoOrders;
  }, [isSignedIn, mergedCloudOrders, demoOrders]);

  const customerOrders = useMemo(() => {
    if (isSignedIn && mergedCloudOrders.length > 0 && uid) {
      return mergedCloudOrders.filter((o) => o.customerId === uid);
    }
    return allOrders.filter((o) => o.customerId === 'demo-customer' || o.customerId === uid);
  }, [allOrders, mergedCloudOrders, isSignedIn, uid]);

  const tailorOrders = useMemo(() => {
    if (isSignedIn && mergedCloudOrders.length > 0 && uid) {
      if (isAdminAccount) return mergedCloudOrders;
      const assigned = mergedCloudOrders.filter((o) => o.tailorId === uid);
      return assigned.length > 0 ? assigned : demoOrders;
    }
    return demoOrders;
  }, [isSignedIn, isAdminAccount, mergedCloudOrders, uid, demoOrders]);

  const savedProfiles = useMemo(() => {
    if (isSignedIn && cloudProfiles.length > 0) return cloudProfiles;
    return demoProfiles;
  }, [isSignedIn, cloudProfiles, demoProfiles]);

  const activeChatOrder = useMemo(
    () => allOrders.find((o) => o.id === activeChatOrderId) || null,
    [allOrders, activeChatOrderId]
  );

  // 1. Firebase Auth Readiness Gate + Profile Bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsAdminAccount(false);
        setCloudOrders([]);
        setAssignedTailorOrders([]);
        setCloudProfiles([]);
        setMyCloudTailor(null);
        setUserProfile(DEFAULT_GUEST_PROFILE);
        setAuthReady(true);
        return;
      }

      let adminFlag = Boolean(user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL);
      if (!adminFlag && user.emailVerified) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          if (adminSnap.exists()) adminFlag = true;
        } catch {
          // Non-admin user
        }
      }
      setIsAdminAccount(adminFlag);

      // Ensure private user document exists (Master Gate parent for measurements)
      const userDocPath = `users/${user.uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          const data = snap.data() as Partial<UserProfile>;
          setUserProfile({
            uid: user.uid,
            displayName: data.displayName || user.displayName || 'Atelier Client',
            email: data.email || user.email || '',
            phone: data.phone || '',
            defaultAddress: data.defaultAddress || '',
            preferredUnit: data.preferredUnit === 'cm' ? 'cm' : 'in',
          });
        } else {
          const initial: UserProfile = {
            uid: user.uid,
            displayName: (user.displayName || 'Atelier Client').slice(0, 100),
            email: (user.email || '').slice(0, 200),
            phone: '+91 98450 23140',
            defaultAddress:
              'Flat 402, Palm Grove Residency, Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038',
            preferredUnit: 'in',
          };
          await setDoc(doc(db, 'users', user.uid), {
            ...initial,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(initial);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userDocPath);
      }

      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // 2. Live Firestore Subscription for Measurement Profiles
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}/measurements`;
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(20));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: MeasurementProfile[] = snapshot.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: String(raw.userId || uid),
            label: String(raw.label || 'Saved Fit'),
            unit: raw.unit === 'cm' ? 'cm' : 'in',
            bust: Number(raw.bust || 35),
            waist: Number(raw.waist || 29),
            hip: Number(raw.hip || 38),
            shoulderWidth: Number(raw.shoulderWidth || 14.5),
            sleeveLength: Number(raw.sleeveLength || 17),
            armhole: Number(raw.armhole || 16),
            neckDepthFront: Number(raw.neckDepthFront || 7),
            neckDepthBack: Number(raw.neckDepthBack || 4.5),
            garmentLength: Number(raw.garmentLength || 44),
            notes: typeof raw.notes === 'string' ? raw.notes : undefined,
            isDefault: Boolean(raw.isDefault),
            createdAt: tsToIso(raw.createdAt),
            updatedAt: tsToIso(raw.updatedAt),
          };
        });
        setCloudProfiles(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  // 3. Live Firestore Subscription for Orders (Scoped by Customer or Admin)
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = 'orders';
    const q = isAdminAccount
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, path), where('customerId', '==', uid), orderBy('createdAt', 'desc'), limit(50));

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const items: TailoringOrder[] = await Promise.all(
          snapshot.docs.map(async (d) => {
            const raw = d.data() as Record<string, unknown>;
            const attachmentCount = Number(raw.attachmentCount || 0);
            let uploadedPhotos: OrderAttachment[] = [];
            if (attachmentCount > 0) {
              try {
                const attSnap = await getDocs(
                  query(collection(db, `orders/${d.id}/attachments`), limit(3))
                );
                uploadedPhotos = attSnap.docs.map((ad) => {
                  const a = ad.data() as Record<string, unknown>;
                  return {
                    id: ad.id,
                    orderId: d.id,
                    fileName: String(a.fileName || 'design.jpg'),
                    mimeType: 'image/jpeg',
                    dataUrl: String(a.dataUrl || ''),
                  };
                });
              } catch {
                uploadedPhotos = [];
              }
            }
            return {
              id: d.id,
              orderNumber: String(raw.orderNumber || 'SA-1000'),
              customerId: String(raw.customerId || ''),
              tailorId: typeof raw.tailorId === 'string' ? raw.tailorId : undefined,
              tailorName: typeof raw.tailorName === 'string' ? raw.tailorName : undefined,
              customerName: String(raw.customerName || 'Client'),
              customerPhone: String(raw.customerPhone || ''),
              deliveryAddress: String(raw.deliveryAddress || ''),
              garmentCategory: raw.garmentCategory as TailoringOrder['garmentCategory'],
              customInstructions: String(raw.customInstructions || ''),
              neckStyle: String(raw.neckStyle || ''),
              sleeveStyle: String(raw.sleeveStyle || ''),
              liningPreference: String(raw.liningPreference || ''),
              fabricType: String(raw.fabricType || ''),
              fitPreference: raw.fitPreference as TailoringOrder['fitPreference'],
              photoUrls: Array.isArray(raw.photoUrls) ? (raw.photoUrls as string[]) : [],
              attachmentCount,
              uploadedPhotos,
              measurementUnit: raw.measurementUnit === 'cm' ? 'cm' : 'in',
              measurements: raw.measurements as TailoringOrder['measurements'],
              preferredDeliveryDate: String(raw.preferredDeliveryDate || ''),
              estimatedCompletionDate:
                typeof raw.estimatedCompletionDate === 'string' && raw.estimatedCompletionDate
                  ? raw.estimatedCompletionDate
                  : undefined,
              quotedPrice: typeof raw.quotedPrice === 'number' ? raw.quotedPrice : undefined,
              quoteConfirmed: Boolean(raw.quoteConfirmed),
              paymentPlan: (raw.paymentPlan as TailoringOrder['paymentPlan']) || 'unpaid',
              paymentStatus: (raw.paymentStatus as TailoringOrder['paymentStatus']) || 'Unpaid',
              amountPaid: Number(raw.amountPaid || 0),
              depositAmount: typeof raw.depositAmount === 'number' ? raw.depositAmount : undefined,
              paymentReceiptId:
                typeof raw.paymentReceiptId === 'string' ? raw.paymentReceiptId : undefined,
              tailorNotes: typeof raw.tailorNotes === 'string' ? raw.tailorNotes : undefined,
              status: raw.status as OrderStatus,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
              isDemo: false,
            };
          })
        );
        setCloudOrders(items);
        if (items.length > 0) setHasSeededFirestore(true);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdminAccount]);

  // 3b. Live Firestore Subscription for Independent Tailor's Incoming Orders
  useEffect(() => {
    if (!authReady || !uid || isAdminAccount) {
      setAssignedTailorOrders([]);
      return;
    }
    const q = query(collection(db, 'orders'), where('tailorId', '==', uid), limit(50));
    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const items: TailoringOrder[] = await Promise.all(
          snapshot.docs.map(async (d) => {
            const raw = d.data() as Record<string, unknown>;
            const attachmentCount = Number(raw.attachmentCount || 0);
            let uploadedPhotos: OrderAttachment[] = [];
            if (attachmentCount > 0) {
              try {
                const attSnap = await getDocs(
                  query(collection(db, `orders/${d.id}/attachments`), limit(3))
                );
                uploadedPhotos = attSnap.docs.map((ad) => {
                  const a = ad.data() as Record<string, unknown>;
                  return {
                    id: ad.id,
                    orderId: d.id,
                    fileName: String(a.fileName || 'design.jpg'),
                    mimeType: 'image/jpeg',
                    dataUrl: String(a.dataUrl || ''),
                  };
                });
              } catch {
                uploadedPhotos = [];
              }
            }
            return {
              id: d.id,
              orderNumber: String(raw.orderNumber || 'SA-1000'),
              customerId: String(raw.customerId || ''),
              tailorId: typeof raw.tailorId === 'string' ? raw.tailorId : undefined,
              tailorName: typeof raw.tailorName === 'string' ? raw.tailorName : undefined,
              customerName: String(raw.customerName || 'Client'),
              customerPhone: String(raw.customerPhone || ''),
              deliveryAddress: String(raw.deliveryAddress || ''),
              garmentCategory: raw.garmentCategory as TailoringOrder['garmentCategory'],
              customInstructions: String(raw.customInstructions || ''),
              neckStyle: String(raw.neckStyle || ''),
              sleeveStyle: String(raw.sleeveStyle || ''),
              liningPreference: String(raw.liningPreference || ''),
              fabricType: String(raw.fabricType || ''),
              fitPreference: raw.fitPreference as TailoringOrder['fitPreference'],
              photoUrls: Array.isArray(raw.photoUrls) ? (raw.photoUrls as string[]) : [],
              attachmentCount,
              uploadedPhotos,
              measurementUnit: raw.measurementUnit === 'cm' ? 'cm' : 'in',
              measurements: raw.measurements as TailoringOrder['measurements'],
              preferredDeliveryDate: String(raw.preferredDeliveryDate || ''),
              estimatedCompletionDate:
                typeof raw.estimatedCompletionDate === 'string' && raw.estimatedCompletionDate
                  ? raw.estimatedCompletionDate
                  : undefined,
              quotedPrice: typeof raw.quotedPrice === 'number' ? raw.quotedPrice : undefined,
              quoteConfirmed: Boolean(raw.quoteConfirmed),
              paymentPlan: (raw.paymentPlan as TailoringOrder['paymentPlan']) || 'unpaid',
              paymentStatus: (raw.paymentStatus as TailoringOrder['paymentStatus']) || 'Unpaid',
              amountPaid: Number(raw.amountPaid || 0),
              depositAmount: typeof raw.depositAmount === 'number' ? raw.depositAmount : undefined,
              paymentReceiptId:
                typeof raw.paymentReceiptId === 'string' ? raw.paymentReceiptId : undefined,
              tailorNotes: typeof raw.tailorNotes === 'string' ? raw.tailorNotes : undefined,
              status: raw.status as OrderStatus,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
              isDemo: false,
            };
          })
        );
        setAssignedTailorOrders(items);
      },
      () => {
        setAssignedTailorOrders([]);
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdminAccount]);

  // 3c. Public Published Tailor Directory + Reviews Subscription
  useEffect(() => {
    const q = query(collection(db, 'tailors'), where('isPublished', '==', true), limit(30));
    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const list: TailorBoutique[] = await Promise.all(
          snapshot.docs.map(async (d) => {
            const raw = d.data() as Record<string, unknown>;
            let reviews: TailorReview[] = [];
            try {
              const revSnap = await getDocs(
                query(
                  collection(db, `tailors/${d.id}/reviews`),
                  where('tailorId', '==', d.id),
                  limit(25)
                )
              );
              reviews = revSnap.docs
                .map((rd) => {
                  const r = rd.data() as Record<string, unknown>;
                  return {
                    id: rd.id,
                    tailorId: d.id,
                    customerId: String(r.customerId || ''),
                    customerName: String(r.customerName || 'Client'),
                    garmentType: (r.garmentType as GarmentCategory) || 'Blouse',
                    rating: Number(r.rating || 5),
                    comment: String(r.comment || ''),
                    createdAt: tsToIso(r.createdAt),
                  };
                })
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            } catch {
              reviews = [];
            }

            return {
              id: d.id,
              ownerId: String(raw.ownerId || d.id),
              boutiqueName: String(raw.boutiqueName || 'Tailor Boutique'),
              masterTailorName: String(raw.masterTailorName || 'Master Tailor'),
              city: String(raw.city || 'India'),
              locality: String(raw.locality || ''),
              experienceYears: Number(raw.experienceYears || 5),
              turnaroundDays: Number(raw.turnaroundDays || 5),
              startingPrice: Number(raw.startingPrice || 550),
              bio: String(raw.bio || ''),
              specialties: Array.isArray(raw.specialties)
                ? (raw.specialties as GarmentCategory[])
                : ['Blouse', 'Kurti/Suit'],
              sampleProducts: Array.isArray(raw.sampleProducts)
                ? (raw.sampleProducts as TailorSampleProduct[])
                : [],
              reviews,
              isPublished: Boolean(raw.isPublished),
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
              isDemo: false,
            };
          })
        );
        setCloudTailors(list);
      },
      () => {
        // Fallback to sample tailors if offline
      }
    );
    return unsubscribe;
  }, []);

  // 3d. Own Tailor Boutique Document Subscription (even if unpublished draft)
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubscribe = onSnapshot(
      doc(db, 'tailors', uid),
      async (snap) => {
        if (!snap.exists()) {
          setMyCloudTailor(null);
          return;
        }
        const raw = snap.data() as Record<string, unknown>;
        let reviews: TailorReview[] = [];
        try {
          const revSnap = await getDocs(
            query(
              collection(db, `tailors/${uid}/reviews`),
              where('tailorId', '==', uid),
              limit(25)
            )
          );
          reviews = revSnap.docs
            .map((rd) => {
              const r = rd.data() as Record<string, unknown>;
              return {
                id: rd.id,
                tailorId: uid,
                customerId: String(r.customerId || ''),
                customerName: String(r.customerName || 'Client'),
                garmentType: (r.garmentType as GarmentCategory) || 'Blouse',
                rating: Number(r.rating || 5),
                comment: String(r.comment || ''),
                createdAt: tsToIso(r.createdAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        } catch {
          reviews = [];
        }

        setMyCloudTailor({
          id: snap.id,
          ownerId: String(raw.ownerId || uid),
          boutiqueName: String(raw.boutiqueName || 'My Boutique'),
          masterTailorName: String(raw.masterTailorName || userProfile.displayName),
          city: String(raw.city || ''),
          locality: String(raw.locality || ''),
          experienceYears: Number(raw.experienceYears || 5),
          turnaroundDays: Number(raw.turnaroundDays || 5),
          startingPrice: Number(raw.startingPrice || 550),
          bio: String(raw.bio || ''),
          specialties: Array.isArray(raw.specialties)
            ? (raw.specialties as GarmentCategory[])
            : ['Blouse'],
          sampleProducts: Array.isArray(raw.sampleProducts)
            ? (raw.sampleProducts as TailorSampleProduct[])
            : [],
          reviews,
          isPublished: Boolean(raw.isPublished),
          createdAt: tsToIso(raw.createdAt),
          updatedAt: tsToIso(raw.updatedAt),
          isDemo: false,
        });
      },
      () => {
        setMyCloudTailor(null);
      }
    );
    return unsubscribe;
  }, [authReady, uid, userProfile.displayName]);

  const applyPaymentToOrder = useCallback(
    async (order: TailoringOrder, result: VerifiedPaymentResult) => {
      if (isSignedIn && !order.isDemo && uid) {
        const orderPath = `orders/${order.id}`;
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            paymentPlan: result.paymentPlan,
            paymentStatus: result.paymentStatus,
            amountPaid: result.amountPaid,
            depositAmount: result.depositAmount,
            paymentReceiptId: result.paymentReceiptId,
            quoteConfirmed: true,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, orderPath);
        }
      } else {
        setDemoOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  paymentPlan: result.paymentPlan,
                  paymentStatus: result.paymentStatus,
                  amountPaid: result.amountPaid,
                  depositAmount: result.depositAmount,
                  paymentReceiptId: result.paymentReceiptId,
                  quoteConfirmed: true,
                  updatedAt: new Date().toISOString(),
                }
              : o
          )
        );
      }
      setBannerNotice(
        `Payment confirmed for ${order.orderNumber} (${result.paymentStatus} · Ref ${result.paymentReceiptId}).`
      );
    },
    [isSignedIn, uid]
  );

  // 4. Verify Stripe Checkout Redirect Return (?payment=success&session_id=...&orderId=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get('payment');
    const sessionId = params.get('session_id');
    const orderId = params.get('orderId');

    if (paymentState === 'cancelled') {
      setBannerNotice('Stripe checkout was cancelled. You can complete your payment anytime from My Orders.');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (paymentState === 'success' && sessionId && orderId) {
      const target = allOrders.find((o) => o.id === orderId);
      if (!target) return;
      fetch(
        `/api/payments/verify-session?sessionId=${encodeURIComponent(sessionId)}&orderId=${encodeURIComponent(orderId)}`
      )
        .then((r) => r.json())
        .then(
          async (data: {
            paid?: boolean;
            paymentPlan?: 'deposit' | 'full';
            paymentStatus?: 'Deposit Paid' | 'Paid in Full';
            amountPaid?: number;
            depositAmount?: number;
            receiptId?: string;
          }) => {
            if (data.paid && data.receiptId) {
              await applyPaymentToOrder(target, {
                paymentPlan: data.paymentPlan || 'full',
                paymentStatus: data.paymentStatus || 'Paid in Full',
                amountPaid: data.amountPaid || target.quotedPrice || 0,
                depositAmount: data.depositAmount || 0,
                paymentReceiptId: data.receiptId,
              });
              setActiveRole('customer');
              setCustomerTab('my-orders');
            }
          }
        )
        .finally(() => {
          window.history.replaceState({}, '', window.location.pathname);
        });
    }
  }, [allOrders, applyPaymentToOrder]);

  async function handleSignIn() {
    try {
      await signInWithPopup(auth, googleProvider);
      setBannerNotice('Signed in with Google. Your orders and measurement profiles are now synced.');
    } catch {
      setBannerNotice('Google Sign-In was cancelled.');
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setBannerNotice('Signed out. Showing local atelier preview.');
  }

  async function handleSaveUserProfile(updates: Partial<UserProfile>) {
    const next = { ...userProfile, ...updates };
    setUserProfile(next);
    if (isSignedIn && uid) {
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          displayName: next.displayName.slice(0, 100),
          phone: (next.phone || '').slice(0, 30),
          defaultAddress: (next.defaultAddress || '').slice(0, 400),
          preferredUnit: next.preferredUnit,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }

  async function handleSaveMeasurementProfile(
    profileData: Omit<MeasurementProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) {
    const profileId = existingId || `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (isSignedIn && uid) {
      const path = `users/${uid}/measurements/${profileId}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, `users/${uid}/measurements`, profileId), {
            ...profileData,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, `users/${uid}/measurements`, profileId), {
            userId: uid,
            ...profileData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    } else {
      const now = new Date().toISOString();
      setDemoProfiles((prev) => {
        const cleaned = profileData.isDefault
          ? prev.map((p) => ({ ...p, isDefault: false }))
          : prev;
        if (existingId) {
          return cleaned.map((p) =>
            p.id === existingId ? { ...p, ...profileData, updatedAt: now } : p
          );
        }
        return [
          {
            id: profileId,
            userId: 'demo-customer',
            ...profileData,
            createdAt: now,
            updatedAt: now,
          },
          ...cleaned,
        ];
      });
    }
    setBannerNotice(`Saved measurement profile "${profileData.label}".`);
  }

  async function handleDeleteMeasurementProfile(id: string) {
    if (isSignedIn && uid && !id.startsWith('demo-')) {
      const path = `users/${uid}/measurements/${id}`;
      try {
        await deleteDoc(doc(db, `users/${uid}/measurements`, id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    } else {
      setDemoProfiles((prev) => prev.filter((p) => p.id !== id));
    }
  }

  async function handleCreateOrder(payload: NewOrderDraftPayload) {
    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const orderNumber = `SA-${Math.floor(1050 + Math.random() * 8900)}`;

    if (payload.saveMeasurementProfile) {
      await handleSaveMeasurementProfile({
        label: payload.measurementProfileLabel,
        unit: payload.measurementUnit,
        ...payload.measurements,
        notes: `${payload.garmentCategory} · ${payload.fitPreference}`,
        isDefault: savedProfiles.length === 0,
      });
    }

    const createdOrder: TailoringOrder = {
      id: orderId,
      orderNumber,
      customerId: uid || 'demo-customer',
      tailorId: payload.tailorId,
      tailorName: payload.tailorName,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      deliveryAddress: payload.deliveryAddress,
      garmentCategory: payload.garmentCategory,
      customInstructions: payload.customInstructions,
      neckStyle: payload.neckStyle,
      sleeveStyle: payload.sleeveStyle,
      liningPreference: payload.liningPreference,
      fabricType: payload.fabricType,
      fitPreference: payload.fitPreference,
      photoUrls: payload.photoUrls.slice(0, 3),
      attachmentCount: payload.uploadedPhotos.length,
      uploadedPhotos: payload.uploadedPhotos.map((p, idx) => ({
        id: `att_${idx}_${Date.now()}`,
        orderId,
        ...p,
      })),
      measurementUnit: payload.measurementUnit,
      measurements: payload.measurements,
      preferredDeliveryDate: payload.preferredDeliveryDate,
      quoteConfirmed: false,
      paymentPlan: 'unpaid',
      paymentStatus: 'Unpaid',
      amountPaid: 0,
      status: 'Order Submitted',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDemo: !isSignedIn,
    };

    if (isSignedIn && uid) {
      const orderPath = `orders/${orderId}`;
      try {
        await setDoc(doc(db, 'orders', orderId), {
          orderNumber,
          customerId: uid,
          ...(payload.tailorId ? { tailorId: payload.tailorId.slice(0, 128) } : {}),
          ...(payload.tailorName ? { tailorName: payload.tailorName.slice(0, 100) } : {}),
          customerName: payload.customerName.slice(0, 100),
          customerPhone: payload.customerPhone.slice(0, 30),
          deliveryAddress: payload.deliveryAddress.slice(0, 400),
          garmentCategory: payload.garmentCategory,
          customInstructions: payload.customInstructions.slice(0, 1200),
          neckStyle: payload.neckStyle.slice(0, 80),
          sleeveStyle: payload.sleeveStyle.slice(0, 80),
          liningPreference: payload.liningPreference.slice(0, 80),
          fabricType: payload.fabricType.slice(0, 80),
          fitPreference: payload.fitPreference,
          photoUrls: payload.photoUrls.slice(0, 3),
          attachmentCount: payload.uploadedPhotos.length,
          measurementUnit: payload.measurementUnit,
          measurements: payload.measurements,
          preferredDeliveryDate: payload.preferredDeliveryDate,
          quoteConfirmed: false,
          paymentPlan: 'unpaid',
          paymentStatus: 'Unpaid',
          amountPaid: 0,
          status: 'Order Submitted',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (let i = 0; i < payload.uploadedPhotos.length; i++) {
          const att = payload.uploadedPhotos[i];
          const attId = `att_${Date.now()}_${i}`;
          await setDoc(doc(db, `orders/${orderId}/attachments`, attId), {
            orderId,
            customerId: uid,
            fileName: att.fileName.slice(0, 120),
            mimeType: att.mimeType,
            dataUrl: att.dataUrl,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, orderPath);
      }
    } else {
      setDemoOrders((prev) => [createdOrder, ...prev]);
    }

    setPreselectedSample(null);
    setCustomerTab('my-orders');
    setBannerNotice(
      `Order ${orderNumber} submitted${payload.tailorName ? ` to ${payload.tailorName}` : ''}! Track progress live below or chat directly.`
    );

    if (payload.checkoutPaymentChoice === 'deposit' || payload.checkoutPaymentChoice === 'full') {
      setPaymentModalState({
        order: createdOrder,
        totalAmount: payload.estimatedAmount,
        initialPlan: payload.checkoutPaymentChoice,
      });
    }
  }

  async function handleSaveTailorStorefront(payload: TailorStorefrontPayload) {
    const cleanSamples: TailorSampleProduct[] = payload.sampleProducts.slice(0, 6).map((sp, i) => {
      const cleanId = sp.id.replace(/[^a-zA-Z0-9_-]/g, '') || `sp_${Date.now()}_${i}`;
      return {
        id: cleanId,
        title: sp.title.trim().slice(0, 80),
        category: sp.category,
        price: Math.min(500000, Math.max(100, Math.round(sp.price))),
        imageUrl: sp.imageUrl,
        ...(sp.notes && sp.notes.trim() ? { notes: sp.notes.trim().slice(0, 160) } : {}),
      };
    });

    if (isSignedIn && uid) {
      const path = `tailors/${uid}`;
      try {
        const ref = doc(db, 'tailors', uid);
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          await updateDoc(ref, {
            boutiqueName: payload.boutiqueName.slice(0, 100),
            masterTailorName: payload.masterTailorName.slice(0, 80),
            city: payload.city.slice(0, 60),
            locality: payload.locality.slice(0, 100),
            experienceYears: Math.min(70, Math.max(0, Math.round(payload.experienceYears))),
            turnaroundDays: Math.min(60, Math.max(1, Math.round(payload.turnaroundDays))),
            startingPrice: Math.min(100000, Math.max(100, Math.round(payload.startingPrice))),
            bio: payload.bio.slice(0, 600),
            specialties: payload.specialties.slice(0, 6),
            sampleProducts: cleanSamples,
            isPublished: payload.isPublished,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            boutiqueName: payload.boutiqueName.slice(0, 100),
            masterTailorName: payload.masterTailorName.slice(0, 80),
            city: payload.city.slice(0, 60),
            locality: payload.locality.slice(0, 100),
            experienceYears: Math.min(70, Math.max(0, Math.round(payload.experienceYears))),
            turnaroundDays: Math.min(60, Math.max(1, Math.round(payload.turnaroundDays))),
            startingPrice: Math.min(100000, Math.max(100, Math.round(payload.startingPrice))),
            bio: payload.bio.slice(0, 600),
            specialties: payload.specialties.slice(0, 6),
            sampleProducts: cleanSamples,
            isPublished: payload.isPublished,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setSelectedTailorId(uid);
        setBannerNotice(
          `Your boutique "${payload.boutiqueName}" is now ${payload.isPublished ? 'live in the Tailors Directory' : 'saved as a draft'}.`
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    } else {
      const localId = 'tailor-local-owner';
      const now = new Date().toISOString();
      const localTailor: TailorBoutique = {
        id: localId,
        ownerId: 'demo-customer',
        boutiqueName: payload.boutiqueName,
        masterTailorName: payload.masterTailorName,
        city: payload.city,
        locality: payload.locality,
        experienceYears: payload.experienceYears,
        turnaroundDays: payload.turnaroundDays,
        startingPrice: payload.startingPrice,
        bio: payload.bio,
        specialties: payload.specialties,
        sampleProducts: cleanSamples,
        reviews: myStorefront?.reviews || [],
        isPublished: payload.isPublished,
        createdAt: myStorefront?.createdAt || now,
        updatedAt: now,
        isDemo: true,
      };
      setDemoTailors((prev) => {
        const exists = prev.some((t) => t.id === localId);
        return exists ? prev.map((t) => (t.id === localId ? localTailor : t)) : [localTailor, ...prev];
      });
      setSelectedTailorId(localId);
      setBannerNotice(
        `Boutique "${payload.boutiqueName}" saved to your preview directory! Sign in with Google anytime to publish live.`
      );
    }
  }

  async function handleAddTailorReview(
    tailor: TailorBoutique,
    review: { rating: number; garmentType: GarmentCategory; comment: string }
  ) {
    const revId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newReview: TailorReview = {
      id: revId,
      tailorId: tailor.id,
      customerId: uid || 'demo-customer',
      customerName: userProfile.displayName || 'Verified Client',
      garmentType: review.garmentType,
      rating: review.rating,
      comment: review.comment.trim().slice(0, 500),
      createdAt: new Date().toISOString(),
    };

    if (isSignedIn && uid && !tailor.isDemo) {
      const path = `tailors/${tailor.id}/reviews/${revId}`;
      try {
        await setDoc(doc(db, `tailors/${tailor.id}/reviews`, revId), {
          tailorId: tailor.id,
          customerId: uid,
          customerName: newReview.customerName.slice(0, 80),
          garmentType: newReview.garmentType,
          rating: Math.min(5, Math.max(1, Math.round(newReview.rating))),
          comment: newReview.comment,
          createdAt: serverTimestamp(),
        });
        setCloudTailors((prev) =>
          prev.map((t) =>
            t.id === tailor.id ? { ...t, reviews: [newReview, ...t.reviews] } : t
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    } else {
      setDemoTailors((prev) =>
        prev.map((t) =>
          t.id === tailor.id ? { ...t, reviews: [newReview, ...t.reviews] } : t
        )
      );
    }
    setBannerNotice(`Thank you! Your ${review.rating}-star rating for ${tailor.boutiqueName} has been posted.`);
  }

  function handleSelectTailorForOrder(tailor: TailorBoutique, sample?: TailorSampleProduct) {
    setSelectedTailorId(tailor.id);
    setPreselectedSample(sample || null);
    setActiveRole('customer');
    setCustomerTab('new-order');
  }

  function handleOpenTailorOnboarding() {
    setTailorInitialSection('storefront');
    setActiveRole('tailor');
  }

  async function handleConfirmQuoteWithoutPay(order: TailoringOrder) {
    if (isSignedIn && !order.isDemo && uid) {
      const path = `orders/${order.id}`;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          quoteConfirmed: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setDemoOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, quoteConfirmed: true, updatedAt: new Date().toISOString() } : o
        )
      );
    }
    setBannerNotice(`Quote confirmed for ${order.orderNumber}. Our tailor will begin cutting next.`);
  }

  async function handleTailorQuote(
    order: TailoringOrder,
    quote: { quotedPrice: number; estimatedCompletionDate: string; tailorNotes: string }
  ) {
    const depositAmount = Math.round(quote.quotedPrice * 0.4);
    const nextStatus: OrderStatus =
      order.status === 'Order Submitted' ? 'Accepted & Quoted' : order.status;

    if (isSignedIn && !order.isDemo && uid) {
      const path = `orders/${order.id}`;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          quotedPrice: quote.quotedPrice,
          depositAmount,
          estimatedCompletionDate: quote.estimatedCompletionDate,
          tailorNotes: quote.tailorNotes.slice(0, 600),
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setDemoOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                quotedPrice: quote.quotedPrice,
                depositAmount,
                estimatedCompletionDate: quote.estimatedCompletionDate,
                tailorNotes: quote.tailorNotes,
                status: nextStatus,
                updatedAt: new Date().toISOString(),
              }
            : o
        )
      );
    }
    setBannerNotice(`Quote of ${formatINR(quote.quotedPrice)} sent for ${order.orderNumber}.`);
  }

  async function handleTailorDecline(order: TailoringOrder, reason: string) {
    if (isSignedIn && !order.isDemo && uid) {
      const path = `orders/${order.id}`;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          status: 'Declined',
          tailorNotes: reason.slice(0, 600),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setDemoOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, status: 'Declined', tailorNotes: reason, updatedAt: new Date().toISOString() }
            : o
        )
      );
    }
    setBannerNotice(`Order ${order.orderNumber} marked as Declined.`);
  }

  async function handleAdvanceStatus(order: TailoringOrder, nextStatus: OrderStatus) {
    if (isSignedIn && !order.isDemo && uid) {
      const path = `orders/${order.id}`;
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setDemoOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, status: nextStatus, updatedAt: new Date().toISOString() } : o
        )
      );
    }
    setBannerNotice(`Order ${order.orderNumber} moved to ${nextStatus}.`);
  }

  async function handleSeedSampleDataToFirestore() {
    if (!isSignedIn || !uid || !isAdminAccount || hasSeededFirestore) return;
    for (const prof of INITIAL_SAMPLE_PROFILES) {
      const pid = `seed_${prof.id}`;
      await setDoc(doc(db, `users/${uid}/measurements`, pid), {
        userId: uid,
        label: prof.label,
        unit: prof.unit,
        bust: prof.bust,
        waist: prof.waist,
        hip: prof.hip,
        shoulderWidth: prof.shoulderWidth,
        sleeveLength: prof.sleeveLength,
        armhole: prof.armhole,
        neckDepthFront: prof.neckDepthFront,
        neckDepthBack: prof.neckDepthBack,
        garmentLength: prof.garmentLength,
        notes: prof.notes || '',
        isDefault: prof.isDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const ord of INITIAL_SAMPLE_ORDERS) {
      const oid = `seed_${ord.id}`;
      await setDoc(doc(db, 'orders', oid), {
        orderNumber: ord.orderNumber,
        customerId: uid,
        ...(ord.tailorId ? { tailorId: ord.tailorId } : {}),
        ...(ord.tailorName ? { tailorName: ord.tailorName } : {}),
        customerName: ord.customerName,
        customerPhone: ord.customerPhone,
        deliveryAddress: ord.deliveryAddress,
        garmentCategory: ord.garmentCategory,
        customInstructions: ord.customInstructions,
        neckStyle: ord.neckStyle,
        sleeveStyle: ord.sleeveStyle,
        liningPreference: ord.liningPreference,
        fabricType: ord.fabricType,
        fitPreference: ord.fitPreference,
        photoUrls: ord.photoUrls,
        attachmentCount: 0,
        measurementUnit: ord.measurementUnit,
        measurements: ord.measurements,
        preferredDeliveryDate: ord.preferredDeliveryDate,
        ...(ord.estimatedCompletionDate ? { estimatedCompletionDate: ord.estimatedCompletionDate } : {}),
        ...(ord.quotedPrice !== undefined ? { quotedPrice: ord.quotedPrice } : {}),
        quoteConfirmed: ord.quoteConfirmed,
        paymentPlan: ord.paymentPlan,
        paymentStatus: ord.paymentStatus,
        amountPaid: ord.amountPaid,
        ...(ord.depositAmount !== undefined ? { depositAmount: ord.depositAmount } : {}),
        ...(ord.paymentReceiptId ? { paymentReceiptId: ord.paymentReceiptId } : {}),
        ...(ord.tailorNotes ? { tailorNotes: ord.tailorNotes } : {}),
        status: ord.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    setHasSeededFirestore(true);
    setBannerNotice('Sample orders and measurement profiles have been saved to Firestore.');
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1F1C19] pb-20 md:pb-12">
      {/* ── TOP BAR CONTRACT: 1-row, 3 zones separated by gap-8 ── */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E7E2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single Wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveRole('customer');
              setCustomerTab('tailors');
            }}
            className="font-display text-2xl font-semibold tracking-tight text-[#1F1C19] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ragini Boutique
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B635B]">
            <button
              type="button"
              onClick={() => {
                setActiveRole('customer');
                setCustomerTab('tailors');
              }}
              className={`hover:text-[#1F1C19] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRole === 'customer' && customerTab === 'tailors'
                  ? 'text-[#7C2D3B] underline underline-offset-8 decoration-[#7C2D3B]'
                  : ''
              }`}
            >
              Tailors
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveRole('customer');
                setCustomerTab('new-order');
              }}
              className={`hover:text-[#1F1C19] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRole === 'customer' && customerTab === 'new-order'
                  ? 'text-[#7C2D3B] underline underline-offset-8 decoration-[#7C2D3B]'
                  : ''
              }`}
            >
              New Order
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveRole('customer');
                setCustomerTab('my-orders');
              }}
              className={`hover:text-[#1F1C19] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRole === 'customer' && customerTab === 'my-orders'
                  ? 'text-[#7C2D3B] underline underline-offset-8 decoration-[#7C2D3B]'
                  : ''
              }`}
            >
              My Orders
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveRole('customer');
                setCustomerTab('measurements');
              }}
              className={`hover:text-[#1F1C19] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRole === 'customer' && customerTab === 'measurements'
                  ? 'text-[#7C2D3B] underline underline-offset-8 decoration-[#7C2D3B]'
                  : ''
              }`}
            >
              Measurements
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveRole('customer');
                setCustomerTab('profile');
              }}
              className={`hover:text-[#1F1C19] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRole === 'customer' && customerTab === 'profile'
                  ? 'text-[#7C2D3B] underline underline-offset-8 decoration-[#7C2D3B]'
                  : ''
              }`}
            >
              Profile
            </button>
          </nav>

          {/* Zone 3: 1 Primary Contextual Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeRole === 'customer') {
                  setTailorInitialSection('orders');
                  setActiveRole('tailor');
                } else {
                  setActiveRole('customer');
                }
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium hover:bg-[#63222E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeRole === 'customer' ? 'Tailor Studio' : 'Customer Boutique'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        {/* Contextual Workspace Toolbar (Role Indicator + Auth Shortcut) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E7E2D8]">
          <div className="flex items-center gap-2 text-xs text-[#6B635B]">
            <span className="font-medium text-[#1F1C19]">
              {activeRole === 'tailor' ? 'Tailor Admin Dashboard' : 'Customer Boutique'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isSignedIn
                ? `Synced as ${userProfile.email}`
                : 'Loaded with sample boutique orders & measurements'}
            </span>
          </div>

          {!isSignedIn && (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="text-xs font-medium text-[#7C2D3B] hover:underline whitespace-nowrap cursor-pointer"
            >
              Sign in with Google to save to cloud
            </button>
          )}
        </div>

        {/* Dismissible Action Confirmation Notice */}
        {bannerNotice && (
          <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[#F3EFE8] border border-[#E7E2D8] text-xs text-[#1F1C19]">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-[#6B635B] hover:text-[#1F1C19] font-medium shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Role & View */}
        {activeRole === 'tailor' ? (
          <TailorDashboardView
            orders={tailorOrders}
            myStorefront={myStorefront}
            defaultOwnerName={userProfile.displayName}
            isSignedIn={isSignedIn}
            initialSection={tailorInitialSection}
            onSignIn={handleSignIn}
            onSaveStorefront={handleSaveTailorStorefront}
            onQuoteOrder={handleTailorQuote}
            onDeclineOrder={handleTailorDecline}
            onAdvanceStatus={handleAdvanceStatus}
            onOpenChat={(order) => setActiveChatOrderId(order.id)}
            onZoomImage={(src, caption) => setZoomedImage({ src, caption })}
          />
        ) : customerTab === 'tailors' ? (
          <TailorsDirectoryView
            tailors={allTailors}
            currentUserId={uid || 'demo-customer'}
            onSelectTailorForOrder={handleSelectTailorForOrder}
            onAddReview={handleAddTailorReview}
            onOpenTailorOnboarding={handleOpenTailorOnboarding}
            onZoomImage={(src, caption) => setZoomedImage({ src, caption })}
          />
        ) : customerTab === 'new-order' ? (
          <NewOrderFlow
            tailors={allTailors}
            selectedTailor={selectedTailor}
            preselectedSample={preselectedSample}
            onChangeSelectedTailor={(t) => setSelectedTailorId(t.id)}
            savedProfiles={savedProfiles}
            userProfile={userProfile}
            preselectedProfile={preselectedProfile}
            onSubmitOrder={handleCreateOrder}
            onZoomImage={(src, caption) => setZoomedImage({ src, caption })}
          />
        ) : customerTab === 'my-orders' ? (
          <CustomerOrdersView
            orders={customerOrders}
            onConfirmQuoteWithoutPay={handleConfirmQuoteWithoutPay}
            onOpenPayment={(order, plan = 'deposit') =>
              setPaymentModalState({
                order,
                totalAmount: order.quotedPrice ?? BASE_ESTIMATE_BY_CATEGORY[order.garmentCategory],
                initialPlan: plan,
              })
            }
            onOpenChat={(order) => setActiveChatOrderId(order.id)}
            onZoomImage={(src, caption) => setZoomedImage({ src, caption })}
            onStartNewOrder={() => setCustomerTab('new-order')}
          />
        ) : customerTab === 'measurements' ? (
          <SavedMeasurementsView
            profiles={savedProfiles}
            onSaveProfile={handleSaveMeasurementProfile}
            onDeleteProfile={handleDeleteMeasurementProfile}
            onUseForNewOrder={(profile) => {
              setPreselectedProfile(profile);
              setCustomerTab('new-order');
            }}
          />
        ) : (
          <ProfileView
            isSignedIn={isSignedIn}
            isAdminAccount={isAdminAccount}
            activeRole={activeRole}
            userProfile={userProfile}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSaveProfile={handleSaveUserProfile}
            onSwitchRole={(role) => setActiveRole(role)}
            onSeedSampleDataToFirestore={handleSeedSampleDataToFirestore}
            hasSeededFirestore={hasSeededFirestore}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Navigation (5 Thumb-Zone Destinations, <= 15% Viewport Cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E2D8] pb-safe"
      >
        <div className="grid grid-cols-5 h-15 items-center">
          {[
            { id: 'tailors' as CustomerTab, label: 'Tailors', icon: Store },
            { id: 'new-order' as CustomerTab, label: 'New Order', icon: PlusCircle },
            { id: 'my-orders' as CustomerTab, label: 'Orders', icon: ClipboardList },
            { id: 'measurements' as CustomerTab, label: 'Measures', icon: Ruler },
            { id: 'profile' as CustomerTab, label: 'Profile', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeRole === 'customer' && customerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveRole('customer');
                  setCustomerTab(item.id);
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active ? 'text-[#7C2D3B]' : 'text-[#6B635B]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Stripe Checkout Modal */}
      {paymentModalState && (
        <PaymentModal
          order={paymentModalState.order}
          totalAmount={paymentModalState.totalAmount}
          initialPlan={paymentModalState.initialPlan}
          onClose={() => setPaymentModalState(null)}
          onPaymentComplete={(result) => applyPaymentToOrder(paymentModalState.order, result)}
        />
      )}

      {/* Real-Time Per-Order Chat Drawer */}
      {activeChatOrder && (
        <OrderChatDrawer
          order={activeChatOrder}
          activeRole={activeRole}
          currentUserName={
            activeRole === 'tailor'
              ? myStorefront?.masterTailorName || activeChatOrder.tailorName || 'Meera'
              : userProfile.displayName
          }
          isSignedIn={isSignedIn}
          onClose={() => setActiveChatOrderId(null)}
          onZoomImage={(src, caption) => setZoomedImage({ src, caption })}
        />
      )}

      {/* Zoomable Image Lightbox */}
      {zoomedImage && (
        <ImageLightbox
          src={zoomedImage.src}
          caption={zoomedImage.caption}
          onClose={() => setZoomedImage(null)}
        />
      )}

      {/* Quiet Footer (Visible on Mobile & Desktop) */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 mt-14 pt-6 pb-4 border-t border-[#E7E2D8]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6B635B]">
          <span className="inline-flex items-center gap-1.5">
            <Scissors className="w-3.5 h-3.5 text-[#A6834B] shrink-0" />
            <span>Ragini Boutique — Indian Bespoke Women&apos;s Tailoring &amp; Boutique</span>
          </span>
          <span className="font-medium text-[#1F1C19]">
            App made by Suryansh Singh
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
