export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000];

export const EQ_BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'];

export const EQ_BAND_TYPES = ['lowshelf', 'peaking', 'peaking', 'peaking', 'highshelf'];

export const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0],
  Acoustic: [3.5, 1.5, 2, 3, 2.5],
  'Bass Booster': [6.5, 4.5, 0.5, 0, 0],
  Dance: [5, 3, -1, 3.5, 4],
  Electronic: [5.5, 2.5, -2, 3, 5],
  'Hip-Hop': [6, 4, -1.5, 2, 1.5],
  Pop: [-1.5, 2, 4.5, 3.5, 1],
  Rock: [4.5, 2, -1.5, 3, 5],
  'Vocal Booster': [-2, 0.5, 5, 4.5, 2],
};

export const EQ_PRESET_NAMES = [...Object.keys(EQ_PRESETS), 'Custom'];
