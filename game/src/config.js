// Every tuning number, car and track definition in one place. The game renders at a
// fixed 1280x800 logical canvas; the camera follows the player car through the world.
// Speeds are metres per second in the simulation; the HUD shows km/h (x3.6).

export const STEP = 1 / 60;
export const LAPS = 3;
export const FIELD_SIZE = 8;
export const VIEW = { width: 1280, height: 800 };

/** Championship points, 1st to 8th. */
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4];

/** The three cars: distinct silhouettes and genuinely different handling. */
export const CARS = [
  {
    id: 'comet', name: 'Comet S', maker: 'Comet Works',
    desc: 'Balanced GT. Easy to drive fast everywhere.',
    topSpeed: 58, accel: 27, brake: 46, grip: 1.0, steer: 2.35,
    length: 46, width: 22, color: '#ff5a2a', dark: '#c22e0e', accent: '#ffd23e',
    spoiler: true, cabin: 0.42,
  },
  {
    id: 'mantis', name: 'Mantis R', maker: 'Mantis Aero',
    desc: 'Fastest on the straights, weakest grip.',
    topSpeed: 66, accel: 25, brake: 42, grip: 0.95, steer: 2.5,
    length: 52, width: 20, color: '#17c8b8', dark: '#0a7d74', accent: '#e8ff4d',
    spoiler: true, cabin: 0.3,
  },
  {
    id: 'badger', name: 'Badger T', maker: 'Badger Motors',
    desc: 'Grippiest and quickest off the line, lowest top speed.',
    topSpeed: 52, accel: 31, brake: 50, grip: 1.04, steer: 2.15,
    length: 40, width: 24, color: '#ffc21c', dark: '#c78d00', accent: '#20242e',
    spoiler: false, cabin: 0.5,
  },
];

/** The seven AI rivals (invented names) and their base skill. */
export const DRIVERS = [
  { name: 'Vex', car: 'mantis', skill: 0.97, color: '#b388ff' },
  { name: 'Mara', car: 'comet', skill: 0.95, color: '#ff8ab0' },
  { name: 'Juno', car: 'badger', skill: 0.93, color: '#7ee787' },
  { name: 'Kip', car: 'comet', skill: 0.9, color: '#79c0ff' },
  { name: 'Sable', car: 'mantis', skill: 0.88, color: '#d2a8ff' },
  { name: 'Rook', car: 'badger', skill: 0.86, color: '#ffa657' },
  { name: 'Faye', car: 'comet', skill: 0.84, color: '#ff7b72' },
];

/**
 * The three circuits. Control points are Catmull-Rom knots in world units (y down);
 * the track builder smooths them into a closed centreline, finds the longest straight
 * for the start/finish line, and marks braking zones where the corners demand it.
 */
export const TRACKS = [
  {
    id: 'ember', name: 'Ember Coast', place: 'Cliffside loop · golden hour',
    desc: 'Fast flowing coastal loop. One tight cliff hairpin, sea on one side.',
    roadWidth: 92, night: false,
    points: [
      [0, -820], [720, -880], [1380, -720], [1830, -320], [1960, 260],
      [1760, 820], [1230, 1080], [760, 940], [560, 560], [760, 180],
      [420, -40], [-80, 60], [-560, -120], [-980, -520], [-760, -900],
    ],
    palette: {
      ground: '#c98a4b', groundFar: '#b5763a', sea: '#2e6f8e', sand: '#e0b070',
      asphalt: '#3d3a44', asphaltEdge: '#2c2931', kerbA: '#e8e4da', kerbB: '#c22e2e',
      line: '#e8e4da', grass: '#7d9b4e', tree: '#4e7a35', treeDark: '#3a5c28',
      rock: '#8a7a68', sky: '#f2a35e', haze: '#f7c489',
    },
  },
  {
    id: 'juniper', name: 'Juniper Hairpins', place: 'Mountain climb · pine shade',
    desc: 'Technical switchbacks. Brake early or the mountain keeps your time.',
    roadWidth: 78, night: false, scale: 0.8,
    points: [
      [0, 0], [760, 60], [1330, -60], [1560, 260], [1180, 520], [820, 820],
      [1240, 1080], [1560, 1420], [1160, 1700], [660, 1560], [380, 1900],
      [820, 2160], [1380, 2020], [1620, 2380], [1120, 2640], [480, 2500],
      [60, 2140], [-240, 1620], [-300, 980], [-180, 420],
    ],
    palette: {
      ground: '#5d7a44', groundFar: '#4c6838', sea: '#3d5a3a', sand: '#8a9a5a',
      asphalt: '#3a3a40', asphaltEdge: '#2a2a2f', kerbA: '#e8e4da', kerbB: '#2e6fc2',
      line: '#e8e4da', grass: '#5d7a44', tree: '#2f5c2a', treeDark: '#23451f',
      rock: '#7a7568', sky: '#a8c8d8', haze: '#c8dde8',
    },
  },
  {
    id: 'neon', name: 'Neon Docks', place: 'Harbour circuit · night',
    desc: 'Ninety-degree dock corners, wet asphalt, neon and headlights.',
    roadWidth: 86, night: true, scale: 0.9,
    points: [
      [0, 0], [700, 0], [1400, 0], [1650, 120], [1650, 500], [1350, 560],
      [1350, 900], [1650, 960], [1650, 1350], [1400, 1450], [700, 1450],
      [0, 1450], [-260, 1350], [-260, 960], [60, 900], [60, 560],
      [-260, 500], [-260, 120],
    ],
    palette: {
      ground: '#14161f', groundFar: '#10121a', sea: '#0a1420', sand: '#1c2030',
      asphalt: '#23242e', asphaltEdge: '#17181f', kerbA: '#e8e4da', kerbB: '#ff2e88',
      line: '#c8cdd8', grass: '#1c2030', tree: '#1f6f5c', treeDark: '#174a3e',
      rock: '#3a3f52', sky: '#0b0e1a', haze: '#1a1440',
    },
  },
];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_DISPLAY = '"Arial Black", system-ui, sans-serif';
