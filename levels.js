/**
 * js/levels.js
 * Hand-designed five-level progression for Orrery: Bimetallic.
 * Grid dimensions: 15 columns x 9 rows (each tile 64x64 px -> 960x576 canvas).
 *
 * Tile legend:
 *   '.' = Celestial void (impassable abyss)
 *   '#' = Solid brass floor plate (permanent)
 *   '~' = Unstable copper-slate plate (crumbles 2.0s after stepped on)
 *   'S' = Player craft start (solid brass plate)
 *   'E' = Celestial exit latch (solid brass plate)
 *   'A'..'D' = Bimetallic switch pad (solid brass plate)
 */
(function (root) {
  'use strict';

  const Orrery = (root.Orrery = root.Orrery || {});

  const TILE_SIZE = 64;
  const GRID_COLS = 15;
  const GRID_ROWS = 9;
  const CRUMBLE_DURATION = 2.0;

  const LEVELS = [
    {
      id: 1,
      name: 'Brass Awakening',
      subtitle: 'Step lightly across unstable plates, tune the dial, and follow the safe brass walk.',
      hint: 'Move with WASD/Arrows. Near the dial, press E (+) or Q (-) to match 55°.',
      map: [
        '...............',
        '...............',
        '.....###.......',
        '.###~#A#~###...',
        '.#S#.......###.',
        '.###.......#E#.',
        '...........###.',
        '...............',
        '...............',
      ],
      switches: [
        { id: 'A', label: 'Dial A', startTemp: 25, targetTemp: 55 },
      ],
      arms: [],
    },
    {
      id: 2,
      name: 'Retrograde Lesson',
      subtitle: 'A counter-clockwise planetary arm sweeps the central ring. Tune both dials.',
      hint: 'Dial A needs cooling (Q). Time the retrograde arm around the central axle.',
      map: [
        '...............',
        '.###...........',
        '.#A#~####......',
        '.###..#.#......',
        '.#S#..#.#..###.',
        '.###..#.#...E#.',
        '......###~#B~..',
        '..........###..',
        '...............',
      ],
      switches: [
        { id: 'A', label: 'Dial A', startTemp: 60, targetTemp: 35 },
        { id: 'B', label: 'Dial B', startTemp: 15, targetTemp: 75 },
      ],
      arms: [
        {
          id: 'arm-retro',
          hubCol: 7,
          hubRow: 4,
          innerRadius: 34,
          length: 146,
          planetRadius: 13,
          startAngle: -Math.PI / 2,
          angularSpeed: 1.0,
          direction: -1, // Retrograde (counter-clockwise)
          reverseInterval: 0,
        },
      ],
    },
    {
      id: 3,
      name: 'Broken Constellation',
      subtitle: 'Plan your bridge order before plates collapse; watch for the reversing sweep.',
      hint: 'Visit A → B → C in sequence. Wait on safe brass before crossing the reversing arm.',
      map: [
        '...............',
        '.###...###.....',
        '.#A#~#~#B#.....',
        '.###...###.....',
        '.~.......~.....',
        '.###...###.###.',
        '.#S#~~~#C#~#E#.',
        '.###...###.###.',
        '...............',
      ],
      switches: [
        { id: 'A', label: 'Dial A', startTemp: 40, targetTemp: 70 },
        { id: 'B', label: 'Dial B', startTemp: 85, targetTemp: 45 },
        { id: 'C', label: 'Dial C', startTemp: 20, targetTemp: 65 },
      ],
      arms: [
        {
          id: 'arm-constellation',
          hubCol: 7,
          hubRow: 4,
          innerRadius: 34,
          length: 128,
          planetRadius: 12,
          startAngle: 0.25,
          angularSpeed: 1.15,
          direction: 1,
          reverseInterval: 3.1, // Reverses direction periodically
        },
      ],
    },
    {
      id: 4,
      name: 'The Twin Orbits',
      subtitle: 'Two counter-sweeping orbits guard narrow bridges. Tune dials in deliberate order.',
      hint: 'Crumbling bridges lock your path behind you: calibrate A, then B, then C.',
      map: [
        '...............',
        '.##.........##.',
        '.#A~#~###~#~B#.',
        '.#...........#.',
        '.S...........~.',
        '.............#.',
        '.E#~#~###~#~C#.',
        '.##.........##.',
        '...............',
      ],
      switches: [
        { id: 'A', label: 'Dial A', startTemp: 15, targetTemp: 45 },
        { id: 'B', label: 'Dial B', startTemp: 80, targetTemp: 50 },
        { id: 'C', label: 'Dial C', startTemp: 30, targetTemp: 90 },
      ],
      arms: [
        {
          id: 'arm-left-orbit',
          hubCol: 4,
          hubRow: 4,
          innerRadius: 32,
          length: 132,
          planetRadius: 12,
          startAngle: 0,
          angularSpeed: 1.0,
          direction: 1,
          reverseInterval: 0,
        },
        {
          id: 'arm-right-orbit',
          hubCol: 10,
          hubRow: 4,
          innerRadius: 32,
          length: 132,
          planetRadius: 12,
          startAngle: Math.PI,
          angularSpeed: 1.1,
          direction: -1,
          reverseInterval: 3.8,
        },
      ],
    },
    {
      id: 5,
      name: 'Celestial Lock',
      subtitle: 'All three orbits engage across fractured brass rings. Four exact locks remain.',
      hint: 'Tuck into safe alcoves at B and D while the central retrograde arm sweeps past.',
      map: [
        '...............',
        '.SA....B....##.',
        '.##~~#~#~#~##C#',
        '.............#.',
        '.............~.',
        '.............#.',
        '.##~~#~#~#~###.',
        '.E.....D.......',
        '...............',
      ],
      switches: [
        { id: 'A', label: 'Dial A', startTemp: 20, targetTemp: 65 },
        { id: 'B', label: 'Dial B', startTemp: 90, targetTemp: 35 },
        { id: 'C', label: 'Dial C', startTemp: 10, targetTemp: 85 },
        { id: 'D', label: 'Dial D', startTemp: 75, targetTemp: 25 },
      ],
      arms: [
        {
          id: 'arm-west',
          hubCol: 3,
          hubRow: 4,
          innerRadius: 30,
          length: 124,
          planetRadius: 11,
          startAngle: 0.4,
          angularSpeed: 1.15,
          direction: 1,
          reverseInterval: 3.0,
        },
        {
          id: 'arm-center',
          hubCol: 7,
          hubRow: 4,
          innerRadius: 32,
          length: 128,
          planetRadius: 12,
          startAngle: -1.1,
          angularSpeed: 1.05,
          direction: -1,
          reverseInterval: 0,
        },
        {
          id: 'arm-east',
          hubCol: 11,
          hubRow: 4,
          innerRadius: 30,
          length: 124,
          planetRadius: 11,
          startAngle: 2.2,
          angularSpeed: 1.2,
          direction: -1,
          reverseInterval: 3.4,
        },
      ],
    },
  ];

  Orrery.CONSTANTS = {
    TILE_SIZE,
    GRID_COLS,
    GRID_ROWS,
    CANVAS_WIDTH: GRID_COLS * TILE_SIZE,
    CANVAS_HEIGHT: GRID_ROWS * TILE_SIZE,
    CRUMBLE_DURATION,
  };

  Orrery.LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
