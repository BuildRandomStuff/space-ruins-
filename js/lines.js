// Every spoken line in the game. Each id has a matching recording in assets/voice/<id>.mp3
// who: e = Ellie, m = crew echo (male voice), f = crew echo (female voice)
export const LINES = {
  // ---- opening on the Moon
  open_1: ['e', "Hey. Hey! You're awake! Oh, thank goodness. I'm Ellie."],
  open_2: ['e', "Our ship, the Wayfarer, broke apart, and its pieces are scattered across eleven worlds. But we can fix it. You and me."],
  open_3: ['e', "First, we need wheels. See the rover? It's missing a few bits. Go and take a look."],
  tut_move: ['e', "Take your time walking. The ground here is gentle, and so is the gravity."],
  tut_grab: ['e', "That wheel belongs to us. Reach out and grab it, then carry it to the glowing outline on the rover."],
  tut_arm: ['e', "The dish is stuck up on that boulder. Point at it and use my arm. I'll fetch it for you!"],
  tut_grapple: ['e', "My arm works on the ground too. Aim far away, hold on, and I'll pull us there. Whee!"],
  tut_hint: ['e', "If you ever get stuck, just ask me. I'll point the way."],

  // ---- moon
  moon_part1: ['e', "One down. Nice hands!"],
  moon_part2: ['e', "Perfect fit. One more to go."],
  moon_rover: ['e', "It works! Rover, meet human. Human, meet rover. Hop in the seat and let's drive to the light."],
  moon_goal: ['e', "The reactor core is resting by the old lander. It's warm, but it's safe to hold."],
  moon_got: ['e', "That's the heart of our ship! Quick, back to the launch ring."],

  // ---- mars
  mars_arrive: ['e', "Welcome to Mars! It's dusty. Really dusty. The rover can't see the sun through all that."],
  mars_task: ['e', "Wipe the dust off the solar deck with your hand. Big sweeps!"],
  mars_rover: ['e', "Shiny! The rover is charging. Let's drive to the dome."],
  mars_goal: ['e', "The navigation computer is locked in that supply crate. Pull the red lever."],
  mars_got: ['e', "With this, the Wayfarer will finally know where it's going. Unlike me."],

  // ---- mercury
  mercury_arrive: ['e', "Mercury. That is a very big sun. The rover's radiator has cracked in the heat."],
  mercury_task: ['e', "Pick up the welding torch, and hold it on each glowing crack."],
  mercury_rover: ['e', "Beautiful welding. I'd put that on a fridge."],
  mercury_goal: ['e', "Our solar wing is bolted to that broken satellite. Pull off the three latches. I can help from far away."],
  mercury_got: ['e', "One solar wing, slightly toasted. Back to the launch ring!"],

  // ---- venus
  venus_arrive: ['e', "This is Venus. The air is thick, the clouds are acid, and the rover blew a fuse. Lovely place."],
  venus_task: ['e', "There's a spare fuse in the grass. Kidding. There's no grass. But there is a fuse nearby."],
  venus_rover: ['e', "And we have power! Head for the light, and stay out of the lava."],
  venus_goal: ['e', "The heat shield is on top of that rock. Aim my arm up there, and I'll pull us up."],
  venus_got: ['e', "Got it! This shield has been to the edge of a star. Now it's ours again."],

  // ---- io
  io_arrive: ['e', "This is Io, the most volcanic moon there is. Bad news. We have a flat tyre."],
  io_task: ['e', "There's a spare wheel around here. Grab it and pop it on."],
  io_rover: ['e', "Wheel's on! Let's roll. Follow the light, and mind the lake. It isn't water."],
  io_goal: ['e', "The thruster is on a rock in the middle of the lava. Don't walk! Let my arm do the reaching."],
  io_got: ['e', "Caught it! Did you see that? Right over the lava! I am amazing."],

  // ---- europa
  europa_arrive: ['e', "Europa! There's a whole ocean hiding under this ice. The rover is frozen solid."],
  europa_task: ['e', "Give the ice a good punch. Go on. It deserves it."],
  europa_rover: ['e', "Freedom! The rover says thank you. Probably."],
  europa_goal: ['e', "The water recycler is trapped inside that big ice block. You know what to do."],
  europa_got: ['e', "Fresh water for the ship. You could finally wash that suit."],

  // ---- titan
  titan_arrive: ['e', "Titan is my favourite. It has lakes, and rain, and orange fog. The rover needs a new battery."],
  titan_task: ['e', "I can see a power cell by the shore. Would you bring it over?"],
  titan_rover: ['e', "All charged up. Let's go to the lake."],
  titan_goal: ['e', "Our antenna sailed off on that little boat. Aim at the boat, hold on tight, and we'll reel it in."],
  titan_got: ['e', "We caught a boat! Best fishing trip ever."],

  // ---- saturn
  saturn_arrive: ['e', "No ground here, only ice and sky. Hold the air and push yourself along, or let my arm pull us from rock to rock."],
  saturn_goal: ['e', "The gyroscope is drifting by that golden light. Slow and steady."],
  saturn_got: ['e', "Now the ship can balance. I'll never tease you for being dizzy again."],

  // ---- pluto
  pluto_arrive: ['e', "Pluto. Small, cold, and still a planet to me. The rover has lost its headlamp fuse."],
  pluto_task: ['e', "The fuse is glowing somewhere close. Bring it to the rover."],
  pluto_rover: ['e', "Lights on! Everything's less scary with the lights on."],
  pluto_goal: ['e', "The cryo battery is buried in the snow here. I'll beep faster when we're close. Then dig!"],
  pluto_got: ['e', "You found it! I beeped, you dug. Teamwork."],

  // ---- lava world
  lava_arrive: ['e', "Okay. This planet is mostly lava. Who approved this? The rover has cracked again."],
  lava_task: ['e', "Same as before. Torch on the cracks until they cool."],
  lava_rover: ['e', "Good as new. Well, good as slightly melted."],
  lava_goal: ['e', "The plasma injector is on the tall black rock. Use my arm to swing up. If you slip, I'll catch you."],
  lava_got: ['e', "Ha! Take that, floor. One more piece to go!"],

  // ---- veyra
  veyra_arrive: ['e', "Oh, wow. This is Veyra. The crystals sing here. The rover is covered in glowing pollen."],
  veyra_task: ['e', "Brush the pollen off, nice and gently."],
  veyra_rover: ['e', "All clean. Follow the music!"],
  veyra_goal: ['e', "The jump crystal will only wake up for the right song. Listen, then touch the crystals in the same order."],
  veyra_simon_ok: ['e', "Yes! Again, a little longer this time."],
  veyra_simon_bad: ['e', "Not quite. Listen once more."],
  veyra_got: ['e', "It's singing back to us. This is it. The last piece. Let's go home."],

  // ---- on the ship
  ship_first: ['e', "Welcome aboard the Wayfarer. And look! In here, I get my body back. Ta-da!"],
  ship_first2: ['e', "She's a bit of a ruin. But every piece we bring home wakes her up a little more."],
  ship_install: ['e', "Carry the part to the glowing socket, then pull the breaker."],
  ship_table: ['e', "All done! Touch the next world on the star table when you're ready to go."],
  ship_reactor: ['e', "The reactor is beating again! Can you hear that hum? I missed that hum."],
  ship_nav: ['e', "Navigation is online. We are officially no longer lost."],
  ship_solar: ['e', "Solar power! The lights are coming back."],
  ship_shield: ['e', "Shields are up. No more surprise meteors at breakfast."],
  ship_thruster: ['e', "Thruster ready. Want to hear a joke about it? It's a real blast."],
  ship_water: ['e', "Water is flowing. The little garden is growing again. Look!"],
  ship_comms: ['e', "The radio works! It's mostly static. But it's happy static."],
  ship_gyro: ['e', "Balanced at last. The ring is turning smoothly."],
  ship_cryo: ['e', "Backup power is ready. If the lights go out, we'll be fine."],
  ship_plasma: ['e', "The engine is almost there. It only needs its crystal."],
  ship_jump: ['e', "That's everything. You rebuilt a whole ship. Pull the big lever when you're ready."],
  jump_1: ['e', "Three. Two. One. Hold my hand. Well, my gripper."],
  jump_2: ['e', "We did it! The Wayfarer flies again!"],
  free_1: ['e', "The whole galaxy is open now. Black holes, wormholes, everything. Where would you like to go?"],

  // ---- free explore places
  deep_arrive: ['e', "There's our ship from the outside! And that big blue marble is a wormhole. Go on, touch it."],
  deep_worm: ['e', "Wooo! Did we just go to another galaxy and back? Again! Again!"],
  ton_arrive: ['e', "This is Ton Six Eighteen. It weighs as much as sixty six billion suns. Don't worry, we're parked at a safe distance."],
  bh_arrive: ['e', "Welcome to the black hole gallery. Three giants. Look how the light bends around them."],
  museum_arrive: ['e', "This is the star museum. You can pick up the planets. Please don't throw them. Okay, throw one."],
  free_world: ['e', "No missions today. Let's just explore."],

  // ---- hints and chatter
  hint_generic: ['e', "It's this way. Follow my arm."],
  hint_rover: ['e', "The rover still needs us. I'm pointing at it."],
  hint_goal: ['e', "Head for the tall beam of light."],
  hint_ring: ['e', "The launch ring will take us back to the ship. Step right into it."],
  hint_arm: ['e', "Too far to reach? That's what my arm is for."],
  hint_none: ['e', "We're doing fine. Have a look around. I think something funny is hidden here."],
  arm_grab: ['e', "Got it!"],
  arm_miss: ['e', "Oops. Too far for my arm."],
  arm_whee: ['e', "Whee!"],
  drop: ['e', "Careful! I'll bring that back."],
  hot: ['e', "Hot, hot, hot! I've got you."],
  lost: ['e', "Whoa, that's far enough. Let me bring you back."],
  pet_1: ['e', "Hee hee! That tickles."],
  pet_2: ['e', "Aww. I like you too."],
  idle_1: ['e', "I counted the stars once. I got to nine, and then I got distracted."],
  idle_2: ['e', "You're doing really well, you know."],
  idle_3: ['e', "If you ever feel dizzy, just sit down for a minute. The planets will wait."],
  idle_4: ['e', "Do you think the rover has feelings? I think the rover has feelings."],
  blue_on: ['e', "Blue sky mode. No dark, no stars, just a sunny day everywhere we go."],
  blue_off: ['e', "Okay, back to the stars."],

  // ---- easter eggs
  duck_1: ['e', "Is that a rubber duck in a space helmet? We are keeping it."],
  duck_n: ['e', "Another duck! For the shelf!"],
  duck_all: ['e', "That's every single duck! You're the captain of the ducks now. I made you a present. Look at my hat!"],
  egg_golf: ['e', "Somebody played golf up here once. Really! Have a swing."],
  egg_monolith: ['e', "It's just a black rectangle. Why do I feel smarter?"],
  egg_potato: ['e', "Someone grew potatoes on Mars. With science! And, um, other things."],
  egg_oldrover: ['e', "Oh. This little rover worked for years and years, all alone. Let's say thank you."],
  egg_sunscreen: ['e', "Sunscreen. Factor five million. Finally, something strong enough."],
  egg_lenscap: ['e', "A lens cap! A probe came all this way, and landed its arm right on its own lens cap. True story."],
  egg_pizza: ['e', "I always said Io looks like a pizza. And now there's a pizza. I rest my case."],
  egg_fish: ['e', "Did something just swim under the ice? No. Nope. Didn't see it."],
  egg_planet: ['e', "Still a planet. I agree with this sign."],
  egg_marshmallow: ['e', "Hold the marshmallow near the lava. Perfect! Golden brown."],
  egg_disco: ['e', "That's Twinkle Twinkle! You know what that means. Dance party!"],
  egg_books: ['e', "A bookshelf, all the way out here? I feel like it's trying to tell us something."],
  egg_car: ['e', "Is that a red sports car? In space? Humans are so strange. I love it."],
  egg_record: ['e', "A golden record. It's a hello to anyone who might be listening. Hello!"],
  egg_flat: ['e', "And this one is the flat Earth. It's in the comedy section."],
  egg_towel: ['e', "Always know where your towel is. That's just good advice."],
  egg_konami: ['e', "Up, up, down, down. You know the old codes! Big head mode, activated."],

  // ---- crew echoes (recordings left by the old crew)
  echo_moon: ['m', "Engineer's log. We parked the lander and played golf. Tell the captain it was a scientific golf ball."],
  echo_mars: ['f', "Commander's log. The mountain here is three times taller than Everest. We are not climbing it. We voted."],
  echo_mercury: ['m', "Mapper's log. One day here lasts longer than one year. My birthday has been on for two months."],
  echo_venus: ['f', "Volcano team. It's hot enough to melt lead. We melted some lead. Morale is high."],
  echo_io: ['m', "Sampler's log. The yellow stuff is sulfur. The whole moon smells of old eggs."],
  echo_europa: ['f', "Driller's log. We heard a sound under the ice today. It was singing. Nobody has drilled since."],
  echo_titan: ['m', "Shore log. I built a little boat and set it free. I hope somebody finds it."],
  echo_pluto: ['f', "Chemist's log. From here, the sun is just a bright star. It still feels like it's waving at us."],
  echo_lava: ['m', "Final notes from the lava world. The floor is lava. That's it. That's the whole report."],
  echo_veyra: ['f', "Veyra log. The crystals learned our lullaby. If you can hear this, sing it back to them."],
  echo_saturn: ['f', "Ring walk. I caught a piece of the rings in my hand. It's older than everything I've ever loved."],
};
