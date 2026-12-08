import type { BodyMeasurements, MeasurementUnit } from '../types/atelier';

export type MeasurementFieldKey = keyof BodyMeasurements;

export const MEASUREMENT_GUIDE_TIPS: Record<
  MeasurementFieldKey,
  { label: string; tip: string; anchor: string }
> = {
  bust: {
    label: 'Bust',
    tip: 'Wrap the tape level around the fullest part of the bust, keeping one finger underneath for comfortable breathing ease.',
    anchor: 'Fullest chest circumference',
  },
  waist: {
    label: 'Waist',
    tip: 'Measure around your natural waistline—the narrowest hollow just above the navel—standing relaxed without pulling tight.',
    anchor: 'Natural waist hollow',
  },
  hip: {
    label: 'Hip',
    tip: 'Stand with feet together and wrap the tape horizontally around the fullest part of the hips and seat.',
    anchor: 'Fullest seat circumference',
  },
  shoulderWidth: {
    label: 'Shoulder Width',
    tip: 'Measure across the upper back from the outer bony edge of the left shoulder joint straight to the right shoulder joint.',
    anchor: 'Shoulder bone to shoulder bone',
  },
  sleeveLength: {
    label: 'Sleeve Length',
    tip: 'With your arm slightly bent, measure from the outer shoulder seam down to your desired sleeve hem (elbow, 3/4, or wrist).',
    anchor: 'Shoulder point to hem',
  },
  armhole: {
    label: 'Armhole',
    tip: 'Loop the tape gently from the top of the shoulder down under the armpit and back up, allowing a comfortable finger width.',
    anchor: 'Full shoulder-to-underarm loop',
  },
  neckDepthFront: {
    label: 'Front Neck Depth',
    tip: 'Place the tape at the high shoulder point near the base of the neck and angle diagonally down to where you want the front neckline to sit.',
    anchor: 'High shoulder to center front',
  },
  neckDepthBack: {
    label: 'Back Neck Depth',
    tip: 'Measure vertically down the center of the upper back from the base of the neck bone to your desired back neckline drop.',
    anchor: 'Back collar bone to drop',
  },
  garmentLength: {
    label: 'Full Garment Length',
    tip: 'Measure straight down from the highest point of the shoulder beside the neck, over the bust, to the exact finished hem length.',
    anchor: 'High shoulder to finished hem',
  },
};

interface MeasurementGuideDiagramProps {
  activeField: MeasurementFieldKey;
  onSelectField: (field: MeasurementFieldKey) => void;
  values: BodyMeasurements;
  unit: MeasurementUnit;
}

export function MeasurementGuideDiagram({
  activeField,
  onSelectField,
  values,
  unit,
}: MeasurementGuideDiagramProps) {
  const activeTip = MEASUREMENT_GUIDE_TIPS[activeField];

  const isHighlighted = (field: MeasurementFieldKey) => activeField === field;
  const strokeFor = (field: MeasurementFieldKey) =>
    isHighlighted(field) ? '#7C2D3B' : '#A6834B';
  const widthFor = (field: MeasurementFieldKey) => (isHighlighted(field) ? 2.5 : 1.1);
  const opacityFor = (field: MeasurementFieldKey) => (isHighlighted(field) ? 1 : 0.42);

  return (
    <div className="bg-[#F3EFE8]/75 border border-[#E7E2D8] rounded-2xl p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-3">
          <h3 className="font-display text-xl font-semibold text-[#1F1C19]">
            Tailor&apos;s Measurement Guide
          </h3>
          <span className="text-xs font-mono tabular-nums text-[#6B635B]">
            Unit: {unit === 'in' ? 'Inches' : 'Centimeters'}
          </span>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-4 flex items-center justify-center">
          <svg
            viewBox="0 0 260 320"
            className="w-full max-w-[230px] h-auto select-none"
            role="img"
            aria-label="Interactive tailoring dress form measurement diagram"
          >
            {/* Subtle tailor grid lines */}
            <line x1="130" y1="14" x2="130" y2="306" stroke="#E7E2D8" strokeDasharray="3 4" />

            {/* Stylized couture dressmaker form silhouette */}
            <path
              d="M114 26 C114 20 146 20 146 26 L144 44 C162 49 180 56 188 66 L208 158 C209 164 200 168 195 162 L176 96 L172 132 C170 148 161 162 162 174 C164 192 182 214 184 242 L188 294 C150 302 110 302 72 294 L76 242 C78 214 96 192 98 174 C99 162 90 148 88 132 L84 96 L65 162 C60 168 51 164 52 158 L72 66 C80 56 98 49 116 44 Z"
              fill="#FAF9F6"
              stroke="#C9BFB1"
              strokeWidth="1.5"
            />
            {/* Neck finial */}
            <ellipse cx="130" cy="24" rx="14" ry="4" fill="#E7E2D8" stroke="#C9BFB1" strokeWidth="1" />

            {/* Shoulder Width */}
            <g
              onClick={() => onSelectField('shoulderWidth')}
              className="cursor-pointer"
              opacity={opacityFor('shoulderWidth')}
            >
              <line
                x1="74"
                y1="62"
                x2="186"
                y2="62"
                stroke={strokeFor('shoulderWidth')}
                strokeWidth={widthFor('shoulderWidth')}
              />
              <circle cx="74" cy="62" r="3.5" fill={strokeFor('shoulderWidth')} />
              <circle cx="186" cy="62" r="3.5" fill={strokeFor('shoulderWidth')} />
            </g>

            {/* Front Neck Depth */}
            <g
              onClick={() => onSelectField('neckDepthFront')}
              className="cursor-pointer"
              opacity={opacityFor('neckDepthFront')}
            >
              <path
                d="M112 45 Q130 90 148 45"
                fill="none"
                stroke={strokeFor('neckDepthFront')}
                strokeWidth={widthFor('neckDepthFront')}
                strokeDasharray={isHighlighted('neckDepthFront') ? undefined : '3 2'}
              />
              <circle cx="130" cy="68" r="3.5" fill={strokeFor('neckDepthFront')} />
            </g>

            {/* Back Neck Depth */}
            <g
              onClick={() => onSelectField('neckDepthBack')}
              className="cursor-pointer"
              opacity={opacityFor('neckDepthBack')}
            >
              <line
                x1="130"
                y1="38"
                x2="130"
                y2="58"
                stroke={strokeFor('neckDepthBack')}
                strokeWidth={widthFor('neckDepthBack')}
              />
              <circle cx="130" cy="38" r="3" fill={strokeFor('neckDepthBack')} />
              <circle cx="130" cy="58" r="3" fill={strokeFor('neckDepthBack')} />
            </g>

            {/* Armhole */}
            <g
              onClick={() => onSelectField('armhole')}
              className="cursor-pointer"
              opacity={opacityFor('armhole')}
            >
              <ellipse
                cx="82"
                cy="86"
                rx="9"
                ry="22"
                fill="none"
                stroke={strokeFor('armhole')}
                strokeWidth={widthFor('armhole')}
              />
            </g>

            {/* Sleeve Length */}
            <g
              onClick={() => onSelectField('sleeveLength')}
              className="cursor-pointer"
              opacity={opacityFor('sleeveLength')}
            >
              <line
                x1="188"
                y1="66"
                x2="207"
                y2="160"
                stroke={strokeFor('sleeveLength')}
                strokeWidth={widthFor('sleeveLength')}
              />
              <circle cx="188" cy="66" r="3.5" fill={strokeFor('sleeveLength')} />
              <circle cx="207" cy="160" r="3.5" fill={strokeFor('sleeveLength')} />
            </g>

            {/* Bust */}
            <g
              onClick={() => onSelectField('bust')}
              className="cursor-pointer"
              opacity={opacityFor('bust')}
            >
              <path
                d="M86 116 Q130 126 174 116"
                fill="none"
                stroke={strokeFor('bust')}
                strokeWidth={widthFor('bust')}
              />
              <circle cx="86" cy="116" r="3.5" fill={strokeFor('bust')} />
              <circle cx="174" cy="116" r="3.5" fill={strokeFor('bust')} />
            </g>

            {/* Waist */}
            <g
              onClick={() => onSelectField('waist')}
              className="cursor-pointer"
              opacity={opacityFor('waist')}
            >
              <path
                d="M97 170 Q130 177 163 170"
                fill="none"
                stroke={strokeFor('waist')}
                strokeWidth={widthFor('waist')}
              />
              <circle cx="97" cy="170" r="3.5" fill={strokeFor('waist')} />
              <circle cx="163" cy="170" r="3.5" fill={strokeFor('waist')} />
            </g>

            {/* Hip */}
            <g
              onClick={() => onSelectField('hip')}
              className="cursor-pointer"
              opacity={opacityFor('hip')}
            >
              <path
                d="M78 228 Q130 238 182 228"
                fill="none"
                stroke={strokeFor('hip')}
                strokeWidth={widthFor('hip')}
              />
              <circle cx="78" cy="228" r="3.5" fill={strokeFor('hip')} />
              <circle cx="182" cy="228" r="3.5" fill={strokeFor('hip')} />
            </g>

            {/* Full Garment Length */}
            <g
              onClick={() => onSelectField('garmentLength')}
              className="cursor-pointer"
              opacity={opacityFor('garmentLength')}
            >
              <line
                x1="150"
                y1="45"
                x2="150"
                y2="296"
                stroke={strokeFor('garmentLength')}
                strokeWidth={widthFor('garmentLength')}
                strokeDasharray="4 3"
              />
              <circle cx="150" cy="45" r="3.5" fill={strokeFor('garmentLength')} />
              <circle cx="150" cy="296" r="3.5" fill={strokeFor('garmentLength')} />
            </g>
          </svg>
        </div>
      </div>

      {/* Active Tip Callout */}
      <div className="mt-4 pt-4 border-t border-[#E7E2D8]">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-sm font-semibold text-[#7C2D3B]">{activeTip.label}</span>
          <span className="text-xs font-mono tabular-nums text-[#1F1C19] font-medium">
            {values[activeField]} {unit}
          </span>
        </div>
        <p className="text-xs text-[#6B635B] mb-1.5">{activeTip.anchor}</p>
        <p className="text-xs text-[#1F1C19]/85 leading-relaxed">{activeTip.tip}</p>
      </div>
    </div>
  );
}
