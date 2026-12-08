import { useEffect, useState } from 'react';
import { Database, LogIn, LogOut, ShieldCheck, User } from 'lucide-react';
import type { MeasurementUnit, UserProfile, UserRole } from '../types/atelier';

interface ProfileViewProps {
  isSignedIn: boolean;
  isAdminAccount: boolean;
  activeRole: UserRole;
  userProfile: UserProfile;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onSwitchRole: (role: UserRole) => void;
  onSeedSampleDataToFirestore: () => Promise<void>;
  hasSeededFirestore: boolean;
}

export function ProfileView({
  isSignedIn,
  isAdminAccount,
  activeRole,
  userProfile,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onSwitchRole,
  onSeedSampleDataToFirestore,
  hasSeededFirestore,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(userProfile.displayName);
  const [phone, setPhone] = useState(userProfile.phone || '');
  const [defaultAddress, setDefaultAddress] = useState(userProfile.defaultAddress || '');
  const [preferredUnit, setPreferredUnit] = useState<MeasurementUnit>(userProfile.preferredUnit);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setDisplayName(userProfile.displayName);
    setPhone(userProfile.phone || '');
    setDefaultAddress(userProfile.defaultAddress || '');
    setPreferredUnit(userProfile.preferredUnit);
  }, [userProfile]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        phone: phone.trim(),
        defaultAddress: defaultAddress.trim(),
        preferredUnit,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#1F1C19]">Atelier Account &amp; Preferences</h1>
        <p className="text-sm text-[#6B635B] mt-1">
          Manage your doorstep delivery details, measurement unit defaults, and cloud sync with Google Sign-In.
        </p>
      </div>

      {/* Authentication & Role Card */}
      <div className="bg-white border border-[#E7E2D8] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#F3EFE8] flex items-center justify-center text-[#7C2D3B] shrink-0">
            {isAdminAccount ? <ShieldCheck className="w-5 h-5" /> : <User className="w-5 h-5" />}
          </div>
          <div>
            <p className="text-sm font-semibold text-[#1F1C19]">
              {isSignedIn ? userProfile.displayName : 'Guest Preview Session'}
            </p>
            <p className="text-xs text-[#6B635B]">
              {isSignedIn
                ? `${userProfile.email} · ${isAdminAccount ? 'Verified Tailor Admin' : 'Customer Account'}`
                : 'Sign in with Google to sync custom orders, quotes, chat history, and saved measurements across devices.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isSignedIn ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="min-h-[44px] px-4 rounded-xl border border-[#E7E2D8] text-xs font-medium text-[#1F1C19] inline-flex items-center gap-2 hover:bg-[#F3EFE8] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-2 hover:bg-[#63222E] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
          )}
        </div>
      </div>

      {/* Role Switcher & Firestore Sample Seed */}
      <div className="bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1F1C19]">Active Workspace Mode</h2>
            <p className="text-xs text-[#6B635B] mt-0.5">
              Switch between Customer Boutique ordering and the Tailor Admin dashboard.
            </p>
          </div>
          <div className="flex items-center p-1 bg-[#F3EFE8] rounded-xl">
            <button
              type="button"
              onClick={() => onSwitchRole('customer')}
              className={`min-h-[40px] px-4 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeRole === 'customer' ? 'bg-white text-[#1F1C19] shadow-xs' : 'text-[#6B635B]'
              }`}
            >
              Customer View
            </button>
            <button
              type="button"
              onClick={() => onSwitchRole('tailor')}
              className={`min-h-[40px] px-4 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeRole === 'tailor' ? 'bg-white text-[#1F1C19] shadow-xs' : 'text-[#6B635B]'
              }`}
            >
              Tailor Studio
            </button>
          </div>
        </div>

        {isSignedIn && isAdminAccount && !hasSeededFirestore && (
          <div className="pt-4 border-t border-[#E7E2D8] flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#1F1C19]">Populate Firestore with Sample Orders</p>
              <p className="text-xs text-[#6B635B]">
                Copy the 4 realistic boutique orders and 2 measurement profiles into your live Firestore database once.
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onSeedSampleDataToFirestore();
                } finally {
                  setSeeding(false);
                }
              }}
              className="min-h-[40px] px-4 rounded-xl border border-[#7C2D3B] text-[#7C2D3B] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#7C2D3B]/5 cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Loading into Firestore...' : 'Load Sample Orders to Cloud'}
            </button>
          </div>
        )}
      </div>

      {/* Contact & Delivery Defaults Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-4"
      >
        <h2 className="font-display text-xl font-semibold text-[#1F1C19]">
          Saved Contact &amp; Delivery Defaults
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Full Name</label>
            <input
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Phone Number</label>
            <input
              type="tel"
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
            Default Delivery Address
          </label>
          <textarea
            rows={2}
            maxLength={400}
            value={defaultAddress}
            onChange={(e) => setDefaultAddress(e.target.value)}
            className="w-full p-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">
            Preferred Measurement Unit
          </label>
          <div className="inline-flex items-center p-1 bg-[#F3EFE8] rounded-xl">
            {(['in', 'cm'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setPreferredUnit(u)}
                className={`min-h-[38px] px-4 text-xs font-medium rounded-lg cursor-pointer ${
                  preferredUnit === u ? 'bg-white text-[#1F1C19] shadow-xs' : 'text-[#6B635B]'
                }`}
              >
                {u === 'in' ? 'Inches (in)' : 'Centimeters (cm)'}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium hover:bg-[#63222E] transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
          {savedNotice && <span className="text-xs text-emerald-700 font-medium">Preferences saved.</span>}
        </div>
      </form>
    </div>
  );
}
