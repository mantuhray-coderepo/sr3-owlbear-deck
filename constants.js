/**
 * Global constants, metadata keys, tab identifiers, and SR3 rules lookup tables
 * (visibility, weather, firing modes, ammo presets, explosives, magic, and Matrix).
 */
export const EXTENSION_ID = 'com.sr3-tactical.deck';
export const SCENE_METADATA_KEY = `${EXTENSION_ID}/encounter`;
export const ROLL_LOG_METADATA_KEY = `${EXTENSION_ID}/roll-log`;
export const ITEM_METADATA_KEY = `${EXTENSION_ID}/entity`;
export const ATTACHMENT_METADATA_KEY = `${EXTENSION_ID}/attachment`;
export const CONTEXT_MENU_ADD_ROSTER_ID = `${EXTENSION_ID}/add-to-roster`;
export const CONTEXT_MENU_TOGGLE_INIT_ID = `${EXTENSION_ID}/toggle-initiative`;

export const TABS = {
  ROSTER: 'roster',
  COMBAT: 'combat',
  DICE: 'dice',
  MATRIX: 'matrix',
  ASTRAL: 'astral',
  RIGGING: 'rigging',
  DISPLAY: 'display',
  GM_SCREEN: 'gm_screen'
};

export const COMBAT_SUBTABS = {
  INITIATIVE: 'initiative',
  RESOLVER: 'resolver',
  ENTITY_OPS: 'entity_ops',
  EXPLOSIVES: 'explosives',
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
export const RIGGING_SUBTABS = {
  OPERATIONS: 'operations',
  GUNNERY_RAM: 'gunnery_ram'
};

export const ROLL_ENGINES = {
  CONSOLE: 'console',
  DICE_PLUS: 'dice_plus'
};

export const ENTITY_TYPES = {
  PC: 'pc',
  NPC: 'npc',
  CRITTER: 'critter',
  VEHICLE: 'vehicle',
  MATRIX: 'matrix',
  IC: 'ic'
};

export const ENTITY_TYPE_LABELS = {
  pc: 'PC',
  npc: 'NPC',
  critter: 'Critter / Spirit',
  vehicle: 'Vehicle / Drone',
  matrix: 'Matrix Persona',
  ic: 'IC Construct'
};

export const ENHANCEMENT_SOURCES = {
  CYBERWARE: 'cyberware',
  BIOWARE: 'bioware',
  MAGIC: 'magic',
  ADEPT: 'adept',
  OTHER: 'other'
};

export const ENHANCEMENT_SOURCE_LABELS = {
  cyberware: 'Cyberware',
  bioware: 'Bioware',
  magic: 'Magic / Spell',
  adept: 'Adept Power',
  other: 'Other'
};

export const VISION_MODES = {
  NORMAL: 'normal',
  LOW_LIGHT: 'low_light',
  THERMOGRAPHIC: 'thermographic'
};

export const VISION_LABELS = {
  normal: 'Normal Vision',
  low_light: 'Low-Light Vision',
  thermographic: 'Thermographic Vision'
};

export const MOVEMENT_MODES = {
  STATIONARY: 'stationary',
  WALKING: 'walking',
  RUNNING: 'running'
};

export const MOVEMENT_LABELS = {
  stationary: 'Stationary (+0)',
  walking: 'Walking (+1 Atk)',
  running: 'Running (+4 Atk / +2 Def)'
};

export const LIGHTING_LEVELS = [
  { id: 'normal', label: 'Normal / Daylight (+0)', baseTn: 0 },
  { id: 'partial', label: 'Partial Light / Glare (+1)', baseTn: 1 },
  { id: 'minimal', label: 'Minimal Light / Shadows (+2)', baseTn: 2 },
  { id: 'darkness', label: 'Total Darkness (+8)', baseTn: 8 }
];

export const WEATHER_LEVELS = [
  { id: 'clear', label: 'Clear / None (+0)', baseTn: 0, blocksThermo: false },
  { id: 'light_rain', label: 'Light Rain / Fog / Smoke (+1)', baseTn: 1, blocksThermo: false },
  { id: 'heavy_rain', label: 'Heavy Rain / Dense Fog (+2)', baseTn: 2, blocksThermo: false },
  { id: 'thermal_smoke', label: 'Thermal Smoke (+2 / +6 Thermo)', baseTn: 2, blocksThermo: true }
];

export const RANGE_BANDS = [
  { id: 'short', label: 'Short (TN 4)', baseTn: 4 },
  { id: 'medium', label: 'Medium (TN 5)', baseTn: 5 },
  { id: 'long', label: 'Long (TN 6)', baseTn: 6 },
  { id: 'extreme', label: 'Extreme (TN 9)', baseTn: 9 }
];

export const FIRING_MODES = [
  { id: 'ss', label: 'Single-Shot (SS)' },
  { id: 'sa', label: 'Semi-Auto (SA)' },
  { id: 'bf', label: 'Burst-Fire (BF, 3 rds)' },
  { id: 'fa', label: 'Full-Auto (FA, 4-10 rds)' }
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
  'Lake Spirit',
  'Mountain Spirit',
  'River Spirit',
  'Sky Spirit',
  'Storm Spirit',
  'Watcher Spirit'
];

export const HOST_SECURITY_CODES = ['Blue', 'Green', 'Orange', 'Red'];

export const ALERT_STATES = [
  { id: 'none', label: 'No Alert (+0 TN)', tnMod: 0 },
  { id: 'passive', label: 'Passive Alert (+2 TN)', tnMod: 2 },
  { id: 'active', label: 'Active Alert (+4 TN + IC)', tnMod: 4 }
];

export const MATRIX_OPERATIONS = [
  { id: 'logon', label: 'Logon to Host', subsystem: 'access', baseTnMod: 0, stealth: true },
  { id: 'locate_file', label: 'Locate File / Data', subsystem: 'index', baseTnMod: 0, stealth: true },
  { id: 'download_file', label: 'Download / Edit File', subsystem: 'files', baseTnMod: 0, stealth: true },
  { id: 'locate_slave', label: 'Locate Slave / Node', subsystem: 'index', baseTnMod: 0, stealth: true },
  { id: 'control_slave', label: 'Control Slave Device', subsystem: 'slave', baseTnMod: 0, stealth: true },
  { id: 'analyze_host', label: 'Analyze Host / IC', subsystem: 'control', baseTnMod: 0, stealth: true },
  { id: 'crash_program', label: 'Crash Program / IC', subsystem: 'control', baseTnMod: 2, stealth: false },
  { id: 'graceful_logoff', label: 'Graceful Logoff', subsystem: 'access', baseTnMod: -2, stealth: true }
];

export const AMMO_TYPES = [
  { id: 'regular', label: 'Regular', powerMod: 0, levelMod: 0, armorMod: 0, forceStun: false },
  { id: 'apds', label: 'APDS (-2 Armor)', powerMod: 0, levelMod: 0, armorMod: -2, forceStun: false },
  { id: 'explosive', label: 'Explosive (+1 Power)', powerMod: 1, levelMod: 0, armorMod: 0, forceStun: false },
  { id: 'flechette', label: 'Flechette (+1 Lvl / +2 Armor)', powerMod: 0, levelMod: 1, armorMod: 2, forceStun: false },
  { id: 'gel', label: 'Gel (-1 Power, Stun, +2 Armor)', powerMod: -1, levelMod: 0, armorMod: 2, forceStun: true },
  { id: 'tracer', label: 'Tracer (-1 Recoil on BF/FA)', powerMod: 0, levelMod: 0, armorMod: 0, forceStun: false }
];

export const RELOAD_METHODS = [
  { id: 'clip', label: 'Clip / Magazine (Simple Action)' },
  { id: 'cylinder', label: 'Cylinder / Internal (Complex Action)' },
  { id: 'belt', label: 'Belt-Fed / Drum (Complex Action)' }
];

export const EXPLOSIVE_PRESETS = [
  { id: 'he_grenade', label: 'Offensive HE Grenade (10S, -1/m)', damageCode: '10S', damageType: 'physical', falloff: 1, vfxElement: 'feu', vfxStyle: 'explosion', radiusCells: 3 },
  { id: 'frag_grenade', label: 'Defensive Frag Grenade (12S, -2/m)', damageCode: '12S', damageType: 'physical', falloff: 2, vfxElement: 'feu', vfxStyle: 'explosion', radiusCells: 2.5 },
  { id: 'concussion', label: 'Concussion Grenade (8S Stun, -1/m)', damageCode: '8S', damageType: 'stun', falloff: 1, vfxElement: 'tonnerre', vfxStyle: 'explosion', radiusCells: 3 },
  { id: 'flashbang', label: 'Flash-Bang Grenade (6S Stun, -1/m)', damageCode: '6S', damageType: 'stun', falloff: 1, vfxElement: 'lumiere', vfxStyle: 'explosion', radiusCells: 3.5 },
  { id: 'smoke', label: 'Thermal Smoke Grenade (0 Dmg, Cloud)', damageCode: '0L', damageType: 'stun', falloff: 1, vfxElement: 'tenebres', vfxStyle: 'nuage', radiusCells: 4 },
  { id: 'rocket_he', label: 'HE Rocket / Missile (14D, -1/m)', damageCode: '14D', damageType: 'physical', falloff: 1, vfxElement: 'feu', vfxStyle: 'explosion', radiusCells: 4.5 }
];
