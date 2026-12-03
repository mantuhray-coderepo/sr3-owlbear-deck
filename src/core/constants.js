export const EXTENSION_ID = 'com.sr3-tactical.deck';
export const ITEM_METADATA_KEY = `${EXTENSION_ID}/combatant`;
export const SCENE_METADATA_KEY = `${EXTENSION_ID}/encounter`;
export const ROLL_LOG_METADATA_KEY = `${EXTENSION_ID}/roll-log`;
export const ATTACHMENT_METADATA_KEY = `${EXTENSION_ID}/attachment`;

export const CONTEXT_MENU_ADD_ROSTER_ID = `${EXTENSION_ID}/ctx-add-roster`;
export const CONTEXT_MENU_TOGGLE_INIT_ID = `${EXTENSION_ID}/ctx-toggle-init`;

export const TABS = {
  ROSTER: 'roster',
  COMBAT: 'combat',
  DICE: 'dice',
  MATRIX: 'matrix',
  ASTRAL: 'astral',
  DISPLAY: 'display',
  GM_SCREEN: 'gm_screen'
};

export const COMBAT_SUBTABS = {
  INITIATIVE: 'initiative',
  RESOLVER: 'resolver',
  MODIFIERS: 'modifiers'
};

export const ASTRAL_SUBTABS = {
  SORCERY: 'sorcery',
  CONJURING: 'conjuring',
  ASTRAL_SPACE: 'astral_space'
};

export const MATRIX_SUBTABS = {
  OPERATIONS: 'operations',
  CYBERCOMBAT: 'cybercombat'
};

export const HOST_SECURITY_CODES = ['Blue', 'Green', 'Orange', 'Red'];

export const ALERT_STATES = [
  { id: 'none', label: 'No Alert (+0 TN)', tnMod: 0 },
  { id: 'passive', label: 'Passive Alert (+2 TN)', tnMod: 2 },
  { id: 'active', label: 'Active Alert (+4 TN)', tnMod: 4 }
];

export const MATRIX_OPERATIONS = [
  { id: 'access', label: 'Log On / Access Node', subsystem: 'access', tallyWeight: 1 },
  { id: 'analyze', label: 'Analyze Host / IC / Icon', subsystem: 'access', tallyWeight: 1 },
  { id: 'locate_file', label: 'Locate Paydata / File', subsystem: 'index', tallyWeight: 1 },
  { id: 'read_write', label: 'Download / Edit File', subsystem: 'files', tallyWeight: 2 },
  { id: 'control_device', label: 'Control Slave / Security', subsystem: 'slave', tallyWeight: 2 },
  { id: 'deceive', label: 'Deceive / Spoof Access', subsystem: 'control', tallyWeight: 1 },
  { id: 'crash_ic', label: 'Crash IC / Utility', subsystem: 'control', tallyWeight: 2 },
  { id: 'graceful_logoff', label: 'Graceful Log Off', subsystem: 'access', tallyWeight: 1 }
];

export const SPELL_CATEGORIES = [
  { id: 'combat', label: 'Combat' },
  { id: 'detection', label: 'Detection' },
  { id: 'health', label: 'Health' },
  { id: 'illusion', label: 'Illusion' },
  { id: 'manipulation', label: 'Manipulation' }
];

export const DRAIN_LEVELS = ['None', 'L', 'M', 'S', 'D'];

export const SPIRIT_TYPES = [
  'Air Elemental',
  'Earth Elemental',
  'Fire Elemental',
  'Water Elemental',
  'City Spirit',
  'Field Spirit',
  'Forest Spirit',
  'Hearth Spirit',
  'Lake / River Spirit',
  'Mountain Spirit',
  'Prairie Spirit',
  'Sky Spirit',
  'Watcher Spirit'
];

export const ENTITY_TYPES = {
  PC: 'pc',
  NPC: 'npc',
  VEHICLE: 'vehicle',
  CRITTER: 'critter',
  MATRIX: 'matrix',
  IC: 'ic'
};

export const ENTITY_TYPE_LABELS = {
  [ENTITY_TYPES.PC]: 'PC',
  [ENTITY_TYPES.NPC]: 'NPC',
  [ENTITY_TYPES.VEHICLE]: 'Vehicle / Drone',
  [ENTITY_TYPES.CRITTER]: 'Critter / Spirit',
  [ENTITY_TYPES.MATRIX]: 'Matrix Persona',
  [ENTITY_TYPES.IC]: 'IC Construct'
};

export const ENHANCEMENT_SOURCES = {
  CYBERWARE: 'cyberware',
  BIOWARE: 'bioware',
  MAGIC: 'magic',
  FOCI: 'foci',
  ADEPT: 'adept',
  OTHER: 'other'
};

export const ENHANCEMENT_SOURCE_LABELS = {
  [ENHANCEMENT_SOURCES.CYBERWARE]: 'Cyberware',
  [ENHANCEMENT_SOURCES.BIOWARE]: 'Bioware',
  [ENHANCEMENT_SOURCES.MAGIC]: 'Spell / Magic',
  [ENHANCEMENT_SOURCES.FOCI]: 'Magic Focus',
  [ENHANCEMENT_SOURCES.ADEPT]: 'Adept Power',
  [ENHANCEMENT_SOURCES.OTHER]: 'Other / Gear'
};

export const VISION_MODES = {
  NORMAL: 'normal',
  LOW_LIGHT: 'low_light',
  THERMOGRAPHIC: 'thermographic'
};

export const VISION_LABELS = {
  [VISION_MODES.NORMAL]: 'Normal Vision',
  [VISION_MODES.LOW_LIGHT]: 'Low-Light Vision',
  [VISION_MODES.THERMOGRAPHIC]: 'Thermographic Vision'
};

export const MOVEMENT_MODES = {
  STATIONARY: 'stationary',
  WALKING: 'walking',
  RUNNING: 'running'
};

export const MOVEMENT_LABELS = {
  [MOVEMENT_MODES.STATIONARY]: 'Stationary (+0)',
  [MOVEMENT_MODES.WALKING]: 'Walking (+1 TN)',
  [MOVEMENT_MODES.RUNNING]: 'Running (+4 TN)'
};

export const LIGHTING_LEVELS = [
  { id: 'normal', label: 'Normal / Daylight (+0)', baseTn: 0 },
  { id: 'partial', label: 'Partial Light / Glare (+1)', baseTn: 1 },
  { id: 'minimal', label: 'Minimal Light / Shadows (+2)', baseTn: 2 },
  { id: 'darkness', label: 'Total Darkness (+8)', baseTn: 8 }
];

export const WEATHER_LEVELS = [
  { id: 'clear', label: 'Clear / Normal (+0)', baseTn: 0, blocksThermo: false },
  { id: 'light_rain', label: 'Light Rain / Fog / Mist (+1)', baseTn: 1, blocksThermo: false },
  { id: 'heavy_rain', label: 'Heavy Rain / Smoke (+2)', baseTn: 2, blocksThermo: false },
  { id: 'thermal_smoke', label: 'Dense Fog / Thermal Smoke (+4)', baseTn: 4, blocksThermo: true }
];

export const FIRING_MODES = [
  { id: 'ss', label: 'Single-Shot (SS) — 1 rd', rounds: 1 },
  { id: 'sa', label: 'Semi-Auto (SA) — 1 rd', rounds: 1 },
  { id: 'bf', label: 'Burst-Fire (BF) — 3 rds', rounds: 3 },
  { id: 'fa', label: 'Full-Auto (FA) — 4–10 rds', rounds: 6 }
];

export const RANGE_BANDS = [
  { id: 'short', label: 'Short Range (TN 4)', baseTn: 4 },
  { id: 'medium', label: 'Medium Range (TN 5)', baseTn: 5 },
  { id: 'long', label: 'Long Range (TN 6)', baseTn: 6 },
  { id: 'extreme', label: 'Extreme Range (TN 9)', baseTn: 9 }
];

export const ROLL_ENGINES = {
  CONSOLE: 'console',
  DICE_PLUS: 'dice_plus'
};
