// Every destination. Positions are [x, z] in metres; -z is straight ahead when you arrive.
export const WORLDS = {
  moon: { name: 'The Moon', blurb: 'Grey hills, one-sixth gravity, and a rover in pieces.', g: 1.62, music: 'calm', spawn: [0.6, 8.5, 0], rover: [6.2, -8.2, 0.5], ring: [-6.5, 4], goal: [-15.5, -18.5], part: 'reactor', photo: 'moon', col: 0x9a9a98 },
  mars: { name: 'Mars', blurb: 'Dust, rust and the tallest volcano anywhere.', g: 3.1, music: 'warm', spawn: [0.3, 9, 0], rover: [7.9, -4, 0.3], ring: [-7, 6], goal: [15, -36], part: 'nav', photo: 'mars', col: 0xc2623a },
  mercury: { name: 'Mercury', blurb: 'A giant sun over ancient craters.', g: 2.6, music: 'fire', spawn: [30, 34, 0.6], rover: [25, 26, 0.7], ring: [36, 32], goal: [-10, -11], part: 'solar', photo: 'mercury', col: 0x8a8580 },
  venus: { name: 'Venus', blurb: 'Golden fog, slow volcanoes, terrible weather.', g: 3.2, music: 'fire', spawn: [0.5, 8, 0], rover: [6, -4, 0.4], ring: [-6, 5], goal: [-42, -48], part: 'shield', photo: 'venus', col: 0xd9a04e },
  io: { name: 'Io', blurb: 'The most volcanic moon there is. Smells of eggs.', g: 1.8, music: 'fire', spawn: [0.4, 8.5, 0], rover: [8, -7.6, 0.4], ring: [-7, 5], goal: [-95, -175], part: 'thruster', photo: 'io', col: 0xd9c04a },
  europa: { name: 'Europa', blurb: 'Blue ice above a hidden ocean.', g: 1.6, music: 'ice', spawn: [0.4, 8.5, 0], rover: [6.5, -4, 0.4], ring: [-6.5, 5], goal: [-34, -44], part: 'water', photo: 'europa', col: 0xb9cdd6 },
  titan: { name: 'Titan', blurb: 'Orange haze and lakes of liquid gas.', g: 1.7, music: 'warm', spawn: [0.4, 8, 0], rover: [-9, 6, 0.2], ring: [8, 9], goal: [2, -7], part: 'comms', photo: 'titan', col: 0xc98b2e },
  saturn: { name: "Saturn's Rings", blurb: 'A river of ice, and no floor at all.', music: 'wonder', part: 'gyro', photo: 'saturn', col: 0xd8c496 },
  pluto: { name: 'Pluto', blurb: 'Small, cold, and still a planet.', g: 1.6, music: 'ice', spawn: [0.4, 8.5, 0], rover: [6.5, -3, 0.4], ring: [-6.5, 5], goal: [-38, -46], part: 'cryo', photo: 'pluto', col: 0xcbb8a4 },
  lava: { name: '55 Cancri e', blurb: 'The floor is lava. Really.', g: 3, music: 'fire', spawn: [0.4, 9, 0], rover: [5.5, 1.5, 0.3], ring: [-6, 8], goal: [-8.5, -13], part: 'plasma', photo: 'lava', col: 0xff6a24 },
  veyra: { name: 'Veyra', blurb: 'A singing world of crystals under twin suns.', g: 2.2, music: 'wonder', spawn: [0.4, 9, 0], rover: [6.5, 3, 0.3], ring: [-6, 8], goal: [-5, -14], clear: [[-5, -14.2, 3.8]], part: 'jump', photo: 'veyra', col: 0xb07ae0 },
};
export const PLACES = {
  deep: { name: 'Wayfarer Orbit', blurb: 'See the ship from outside, a comet, and a wormhole.', music: 'wonder', photo: 'deep', col: 0x4aa3ff },
  ton: { name: 'TON 618', blurb: 'The biggest black hole ever weighed.', music: 'wonder', photo: 'ton', col: 0xffa040 },
  bh: { name: 'Black Hole Gallery', blurb: 'Three giants that bend light itself.', music: 'wonder', photo: 'bh', col: 0xff7a30 },
  museum: { name: 'Star Museum', blurb: 'Hold whole planets in your hands.', music: 'ship', photo: 'museum', col: 0xbfe0ff },
};
export const ORDER = ['moon', 'mars', 'mercury', 'venus', 'io', 'europa', 'titan', 'saturn', 'pluto', 'lava', 'veyra'];
export const SYSTEMS = {
  reactor: { name: 'Reactor Core', color: 0xff8a3a }, nav: { name: 'Navigation Computer', color: 0x4fc3ff }, solar: { name: 'Solar Wing', color: 0x3f6bff }, shield: { name: 'Heat Shield', color: 0xffc14f },
  thruster: { name: 'Main Thruster', color: 0xff5a3a }, water: { name: 'Water Recycler', color: 0x4fe0ff }, comms: { name: 'Comms Antenna', color: 0x9fff8a }, gyro: { name: 'Gyroscope', color: 0xffe27a },
  cryo: { name: 'Cryo Battery', color: 0x9fdcff }, plasma: { name: 'Plasma Injector', color: 0xff62c8 }, jump: { name: 'Jump Crystal', color: 0xc08cff },
};
export const allPlaces = { ...WORLDS, ...PLACES };
// One duck in a space helmet hides in every place, ship included.
export const DUCKS = [...ORDER, 'deep', 'ton', 'bh', 'museum', 'ship'];
