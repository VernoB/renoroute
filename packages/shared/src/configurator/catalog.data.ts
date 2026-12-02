type Label = { fr: string; en: string };

type OptionSeed = { slug: string; label: Label; hex: string };

const PAINT: OptionSeed[] = [
  { slug: 'warm-white', label: { fr: 'Blanc chaud', en: 'Warm white' }, hex: '#F4EFE6' },
  { slug: 'sage-green', label: { fr: 'Vert sauge', en: 'Sage green' }, hex: '#8A9A84' },
  { slug: 'soft-gray', label: { fr: 'Gris doux', en: 'Soft gray' }, hex: '#D5D2CC' },
  { slug: 'deep-navy', label: { fr: 'Bleu marine', en: 'Deep navy' }, hex: '#1F2A44' },
  { slug: 'clay', label: { fr: 'Argile', en: 'Clay' }, hex: '#C47A5A' },
];

const FLOORS: OptionSeed[] = [
  { slug: 'light-oak', label: { fr: 'Chêne clair', en: 'Light oak' }, hex: '#C4A574' },
  { slug: 'warm-walnut', label: { fr: 'Noyer chaud', en: 'Warm walnut' }, hex: '#6B4A32' },
  { slug: 'pale-tile', label: { fr: 'Carrelage pâle', en: 'Pale tile' }, hex: '#E6E1D8' },
];

const CABINETS: OptionSeed[] = [
  { slug: 'warm-white', label: { fr: 'Blanc chaud', en: 'Warm white' }, hex: '#F7F3EC' },
  { slug: 'sage-green', label: { fr: 'Vert sauge', en: 'Sage green' }, hex: '#7E9178' },
  { slug: 'natural-wood', label: { fr: 'Bois naturel', en: 'Natural wood' }, hex: '#C4A574' },
];

const METAL: OptionSeed[] = [
  { slug: 'brushed-nickel', label: { fr: 'Nickel brossé', en: 'Brushed nickel' }, hex: '#C5C7C4' },
  { slug: 'matte-black', label: { fr: 'Noir mat', en: 'Matte black' }, hex: '#2B2B2B' },
  { slug: 'brass', label: { fr: 'Laiton', en: 'Brass' }, hex: '#C6A15B' },
];

const SIDING: OptionSeed[] = [
  { slug: 'warm-white', label: { fr: 'Blanc chaud', en: 'Warm white' }, hex: '#F4EFE6' },
  { slug: 'sage-green', label: { fr: 'Vert sauge', en: 'Sage green' }, hex: '#8A9A84' },
  { slug: 'soft-gray', label: { fr: 'Gris doux', en: 'Soft gray' }, hex: '#D5D2CC' },
  { slug: 'deep-navy', label: { fr: 'Bleu marine', en: 'Deep navy' }, hex: '#1F2A44' },
];

const DOORS: OptionSeed[] = [
  { slug: 'warm-white', label: { fr: 'Blanc chaud', en: 'Warm white' }, hex: '#F7F4EE' },
  { slug: 'deep-navy', label: { fr: 'Bleu marine', en: 'Deep navy' }, hex: '#1F2A44' },
  { slug: 'natural-wood', label: { fr: 'Bois naturel', en: 'Natural wood' }, hex: '#A67C52' },
];

const SURFACE_LABELS = {
  wall: { fr: 'Murs', en: 'Walls' },
  trim: { fr: 'Moulures', en: 'Trim' },
  flooring: { fr: 'Plancher', en: 'Flooring' },
  cabinets: { fr: 'Armoires', en: 'Cabinets' },
  vanity: { fr: 'Meuble-lavabo', en: 'Vanity' },
  fixtures: { fr: 'Quincaillerie', en: 'Fixtures' },
  siding: { fr: 'Revêtement', en: 'Siding' },
  door: { fr: 'Porte', en: 'Door' },
} as const;

type SurfaceId = keyof typeof SURFACE_LABELS;

function options(room: string, surface: string, seeds: readonly OptionSeed[]) {
  return seeds.map((seed) => ({
    id: `${room}-${surface}-${seed.slug}`,
    label: seed.label,
    hex: seed.hex,
  }));
}

function surface(room: string, id: SurfaceId, seeds: readonly OptionSeed[]) {
  return {
    id,
    label: SURFACE_LABELS[id],
    options: options(room, id, seeds),
  };
}

const interior = (room: string, cabinets: SurfaceId | null) => [
  surface(room, 'wall', PAINT),
  surface(room, 'trim', PAINT),
  surface(room, 'flooring', FLOORS),
  ...(cabinets ? [surface(room, cabinets, CABINETS)] : []),
  surface(room, 'fixtures', METAL),
];

/** Generic finishes only. No brand codes, product names, or prices. */
export const CONFIGURATOR_CATALOG = [
  {
    id: 'kitchen',
    label: { fr: 'Cuisine', en: 'Kitchen' },
    surfaces: interior('kitchen', 'cabinets'),
  },
  {
    id: 'bathroom',
    label: { fr: 'Salle de bain', en: 'Bathroom' },
    surfaces: interior('bathroom', 'vanity'),
  },
  {
    id: 'living_room',
    label: { fr: 'Salon', en: 'Living room' },
    surfaces: [
      surface('living_room', 'wall', PAINT),
      surface('living_room', 'trim', PAINT),
      surface('living_room', 'flooring', FLOORS),
    ],
  },
  {
    id: 'bedroom',
    label: { fr: 'Chambre', en: 'Bedroom' },
    surfaces: [
      surface('bedroom', 'wall', PAINT),
      surface('bedroom', 'trim', PAINT),
      surface('bedroom', 'flooring', FLOORS),
    ],
  },
  {
    id: 'exterior',
    label: { fr: 'Extérieur', en: 'Exterior' },
    surfaces: [
      surface('exterior', 'siding', SIDING),
      surface('exterior', 'door', DOORS),
      surface('exterior', 'trim', PAINT),
    ],
  },
] as const;
