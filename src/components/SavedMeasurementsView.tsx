import { useState } from 'react';
import { Plus, Ruler, Trash2 } from 'lucide-react';
import { convertMeasurementValue } from '../lib/media';
import type { BodyMeasurements, MeasurementProfile, MeasurementUnit } from '../types/atelier';
import {
  MeasurementGuideDiagram,
  type MeasurementFieldKey,
} from './MeasurementGuideDiagram';

interface SavedMeasurementsViewProps {
  profiles: MeasurementProfile[];
  onSaveProfile: (
    profile: Omit<MeasurementProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onUseForNewOrder: (profile: MeasurementProfile) => void;
}

const EMPTY_MEASUREMENTS: BodyMeasurements = {
  bust: 35.0,
  waist: 28.5,
  hip: 38.0,
  shoulderWidth: 14.5,
  sleeveLength: 16.5,
  armhole: 15.5,
  neckDepthFront: 6.5,
  neckDepthBack: 5.0,
  garmentLength: 43.0,
};

const FIELD_META: Array<{ key: MeasurementFieldKey; label: string }> = [
  { key: 'bust', label: 'Bust' },
  { key: 'waist', label: 'Waist' },
  { key: 'hip', label: 'Hip' },
  { key: 'shoulderWidth', label: 'Shoulder' },
  { key: 'sleeveLength', label: 'Sleeve' },
  { key: 'armhole', label: 'Armhole' },
  { key: 'neckDepthFront', label: 'Front Neck' },
  { key: 'neckDepthBack', label: 'Back Neck' },
  { key: 'garmentLength', label: 'Full Length' },
];

export function SavedMeasurementsView({
  profiles,
  onSaveProfile,
  onDeleteProfile,
  onUseForNewOrder,
}: SavedMeasurementsViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [label, setLabel] = useState('Everyday Kurti Fit');
  const [unit, setUnit] = useState<MeasurementUnit>('in');
  const [values, setValues] = useState<BodyMeasurements>(EMPTY_MEASUREMENTS);
  const [notes, setNotes] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [activeField, setActiveField] = useState<MeasurementFieldKey>('bust');
  const [saving, setSaving] = useState(false);

  function openNewEditor() {
    setEditingId(null);
    setLabel('New Fit Profile');
    setUnit('in');
    setValues(EMPTY_MEASUREMENTS);
    setNotes('');
    setIsDefault(profiles.length === 0);
    setShowEditor(true);
  }

  function openEditProfile(prof: MeasurementProfile) {
    setEditingId(prof.id);
    setLabel(prof.label);
    setUnit(prof.unit);
    setValues({
      bust: prof.bust,
      waist: prof.waist,
      hip: prof.hip,
      shoulderWidth: prof.shoulderWidth,
      sleeveLength: prof.sleeveLength,
      armhole: prof.armhole,
      neckDepthFront: prof.neckDepthFront,
      neckDepthBack: prof.neckDepthBack,
      garmentLength: prof.garmentLength,
    });
    setNotes(prof.notes || '');
    setIsDefault(prof.isDefault);
    setShowEditor(true);
  }

  function toggleUnit(next: MeasurementUnit) {
    if (next === unit) return;
    setValues((prev) => ({
      bust: convertMeasurementValue(prev.bust, unit, next),
      waist: convertMeasurementValue(prev.waist, unit, next),
      hip: convertMeasurementValue(prev.hip, unit, next),
      shoulderWidth: convertMeasurementValue(prev.shoulderWidth, unit, next),
      sleeveLength: convertMeasurementValue(prev.sleeveLength, unit, next),
      armhole: convertMeasurementValue(prev.armhole, unit, next),
      neckDepthFront: convertMeasurementValue(prev.neckDepthFront, unit, next),
      neckDepthBack: convertMeasurementValue(prev.neckDepthBack, unit, next),
      garmentLength: convertMeasurementValue(prev.garmentLength, unit, next),
    }));
    setUnit(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    setSaving(true);
    try {
      await onSaveProfile(
        {
          label: label.trim(),
          unit,
          ...values,
          notes: notes.trim(),
          isDefault,
        },
        editingId || undefined
      );
      setShowEditor(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1F1C19]">Saved Measurements</h1>
          <p className="text-sm text-[#6B635B] mt-1">
            Store tailored measurement cards for different silhouettes—blouses, kurtis, lehengas, or dresses—and apply them in one tap.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewEditor}
          className="min-h-[44px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium inline-flex items-center gap-2 hover:bg-[#63222E] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Measurement Profile
        </button>
      </div>

      {showEditor && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white border border-[#E7E2D8] rounded-2xl p-6"
        >
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold text-[#1F1C19]">
                {editingId ? 'Edit Measurement Profile' : 'Create Measurement Profile'}
              </h2>
              <div className="flex items-center p-1 bg-[#F3EFE8] rounded-xl">
                {(['in', 'cm'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => toggleUnit(u)}
                    className={`min-h-[36px] px-3 text-xs font-medium rounded-lg cursor-pointer ${
                      unit === u ? 'bg-white text-[#1F1C19] shadow-xs' : 'text-[#6B635B]'
                    }`}
                  >
                    {u === 'in' ? 'Inches' : 'CM'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Profile Name</label>
              <input
                type="text"
                required
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {FIELD_META.map((f) => (
                <div key={f.key}>
                  <label className="block text-xs text-[#6B635B] mb-1">{f.label}</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={values[f.key]}
                      onFocus={() => setActiveField(f.key)}
                      onChange={(e) =>
                        setValues((prev) => ({
                          ...prev,
                          [f.key]: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="w-full h-10 pl-3 pr-8 rounded-lg border border-[#E7E2D8] bg-[#FAF9F6] font-mono text-sm tabular-nums focus:outline-none focus:border-[#7C2D3B]"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#6B635B]">
                      {unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1F1C19] mb-1.5">Fit Notes (Optional)</label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Extra 1 inch ease at waist, prefer side zip"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF9F6] text-sm focus:outline-none focus:border-[#7C2D3B]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#1F1C19] cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 accent-[#7C2D3B]"
              />
              Set as my default profile for new orders
            </label>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium hover:bg-[#63222E] cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="min-h-[44px] px-4 rounded-xl border border-[#E7E2D8] text-xs font-medium text-[#6B635B] hover:text-[#1F1C19] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <MeasurementGuideDiagram
              activeField={activeField}
              onSelectField={setActiveField}
              values={values}
              unit={unit}
            />
          </div>
        </form>
      )}

      {/* Saved Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {profiles.map((prof) => (
          <div
            key={prof.id}
            className="bg-white border border-[#E7E2D8] rounded-2xl p-6 flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6B635B]">
                    <span>{prof.unit === 'in' ? 'Inches' : 'Centimeters'}</span>
                    {prof.isDefault && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#7C2D3B] font-medium">Default Profile</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#1F1C19] mt-0.5">
                    {prof.label}
                  </h3>
                </div>
                <Ruler className="w-5 h-5 text-[#A6834B] shrink-0" />
              </div>

              <dl className="grid grid-cols-3 gap-x-4 gap-y-3 mt-5 pt-4 border-t border-[#E7E2D8] text-xs">
                {FIELD_META.map((f) => (
                  <div key={f.key}>
                    <dt className="text-[#6B635B]">{f.label}</dt>
                    <dd className="font-mono text-sm font-medium tabular-nums text-[#1F1C19] mt-0.5">
                      {prof[f.key]} {prof.unit}
                    </dd>
                  </div>
                ))}
              </dl>

              {prof.notes && (
                <p className="text-xs text-[#6B635B] mt-4 pt-3 border-t border-[#E7E2D8]/70 leading-relaxed">
                  {prof.notes}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E7E2D8]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUseForNewOrder(prof)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#7C2D3B] text-white text-xs font-medium hover:bg-[#63222E] transition-colors cursor-pointer"
                >
                  Use in New Order
                </button>
                <button
                  type="button"
                  onClick={() => openEditProfile(prof)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#E7E2D8] text-xs font-medium text-[#1F1C19] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
                >
                  Edit
                </button>
              </div>
              <button
                type="button"
                aria-label={`Delete ${prof.label}`}
                onClick={() => void onDeleteProfile(prof.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#6B635B] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
