/**
 * Phase 0 Security Rules Verification Specification (Dirty Dozen Adversarial Payloads)
 * Verifies that every adversarial payload targeting /users, /measurements, /orders,
 * /attachments, /messages, and /admins is denied by firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  path: string;
  actor: { uid: string; email: string; email_verified: boolean };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  guardEnforced: string;
}

export const dirtyDozenPayloads: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Order Create',
    operation: 'create',
    path: '/orders/ord_spoof_01',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { customerId: 'custB', status: 'Order Submitted' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'incoming().customerId == request.auth.uid',
  },
  {
    id: 2,
    name: 'Self-Quoting Price Injection on Order Create',
    operation: 'create',
    path: '/orders/ord_quote_02',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { customerId: 'custA', status: 'Accepted & Quoted', quotedPrice: 1 },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: "incoming().status == 'Order Submitted' && !('quotedPrice' in incoming())",
  },
  {
    id: 3,
    name: 'Shadow Field Injection on User Profile',
    operation: 'update',
    path: '/users/custA',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { displayName: 'Alice', isAdmin: true, role: 'tailor' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'isValidUser() keys().hasOnly() + affectedKeys().hasOnly()',
  },
  {
    id: 4,
    name: 'Privilege Escalation Write to /admins',
    operation: 'create',
    path: '/admins/custA',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { uid: 'custA' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'match /admins/{adminId}: allow create, update, delete: if false;',
  },
  {
    id: 5,
    name: 'Cross-Customer PII Read on /orders',
    operation: 'get',
    path: '/orders/ord_owned_by_B',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'existing().customerId == request.auth.uid || isAdmin()',
  },
  {
    id: 6,
    name: 'Email Spoofing (Unverified Admin Email)',
    operation: 'list',
    path: '/orders',
    actor: { uid: 'attacker', email: '99persnal99@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'isVerified() requires request.auth.token.email_verified == true',
  },
  {
    id: 7,
    name: 'State Shortcutting by Customer',
    operation: 'update',
    path: '/orders/ord_owned_by_A',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { status: 'Delivered' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'Tier 2 affectedKeys() excludes status',
  },
  {
    id: 8,
    name: 'Terminal State Tampering on Delivered Order',
    operation: 'update',
    path: '/orders/ord_delivered_A',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { deliveryAddress: 'Changed Address After Delivery' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: "!(existing().status in ['Delivered', 'Declined'])",
  },
  {
    id: 9,
    name: 'Resource Poisoning via Oversized Document ID',
    operation: 'create',
    path: `/orders/${'a'.repeat(1500)}`,
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { customerId: 'custA' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: "isValidId(orderId) enforces size() <= 128 && matches('^[a-zA-Z0-9_\\-]+$')",
  },
  {
    id: 10,
    name: 'Value Poisoning on Allowed Key (Oversized Address)',
    operation: 'update',
    path: '/orders/ord_owned_by_A',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { deliveryAddress: 'X'.repeat(5000) },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'isValidOrder() enforces deliveryAddress.size() <= 400 on every update',
  },
  {
    id: 11,
    name: 'Orphaned Measurement Profile Write Without Parent User',
    operation: 'create',
    path: '/users/custGhost/measurements/m1',
    actor: { uid: 'custGhost', email: 'ghost@example.com', email_verified: true },
    payload: { userId: 'custGhost', label: 'Default' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: 'exists(/databases/$(database)/documents/users/$(userId))',
  },
  {
    id: 12,
    name: 'Impersonating Tailor Role in Order Chat',
    operation: 'create',
    path: '/orders/ord_owned_by_A/messages/msg_spoof',
    actor: { uid: 'custA', email: 'a@example.com', email_verified: true },
    payload: { orderId: 'ord_owned_by_A', senderId: 'custA', senderRole: 'tailor', text: 'Free discount' },
    expectedResult: 'PERMISSION_DENIED',
    guardEnforced: "Non-admin customer messages strictly require incoming().senderRole == 'customer'",
  },
];
