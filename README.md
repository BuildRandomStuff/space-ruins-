# Space Ruins

A VR space adventure that runs in the browser. Your ship, the Wayfarer, is wrecked. Fix your rover, find a part on every world, and bring the ship back to life with a small robot named Ellie.

**Play: https://buildrandomstuff.github.io/space-ruins-/**

- **VR headset (Quest and others):** open the link in the headset's browser and press **Play in VR**.
- **PC VR:** open it in Chrome or Edge with your headset connected.
- **No headset:** press **Play on this screen** and use a keyboard and mouse.

## The game

1. You wake up on the Moon next to a broken rover. Put it back together.
2. Drive to the lost ship part and take it through the launch ring.
3. On the big ship, fit the part and pull the breaker. One more section lights up.
4. Pick the next world on the star table. There are eleven: the Moon, Mars, Mercury, Venus, Io, Europa, Titan, Saturn's rings, Pluto, 55 Cancri e and Veyra.
5. When the ship is whole, pull the big lever. After that you can go anywhere, including a wormhole, two black hole sites and a museum of planets.

Progress saves by itself on the device you play on. In a hurry? The menu has **Skip to free explore**.

## Blue Sky mode

For anyone who finds space scary. The game stays the same, but every black sky becomes a sunny blue one: no darkness, no stars, no giant planets overhead. Turn it on from the start page, the menu, or the blue lever on the ship.

## Ellie

On the ship she is a floating robot. On a planet she folds into a small arm on your shoulder. She tells you what to do, gives a hint when you are stuck, fetches things from far away and pulls you up cliffs. Every line is spoken aloud and has subtitles.

## Controls

| | VR controllers | Keyboard and mouse |
|---|---|---|
| Move / drive | Left stick | W A S D |
| Look / turn | Head, right stick | Mouse |
| Grab, press, pull | Grip | Click or E |
| Ellie's arm (hold to be pulled) | Trigger | Right click or F |
| Jump, or get out of the rover | A | Space |
| Run | | Shift |
| Float up or down in space | Right stick | Space or C |
| Ask Ellie for a hint | B or Y | H |
| Menu | X | M |

Bare hands (hand tracking): pinch to grab things. Pinch your left hand in empty air and drag to walk, or lift it to jump. Pinch your right hand in empty air to send out Ellie’s arm. Look at your left wrist and tap **Menu** for the menu.

## Easter eggs

There are 17 to find, plus 16 ducks in space helmets, one in every place. No spoilers here.

## Running it yourself

There is nothing to build. Serve the folder with any web server, for example:

```
node tools/serve.mjs
```

Then open http://localhost:8377/. VR needs `https` or `localhost`.

| Folder | What is inside |
|---|---|
| `js/` | The game code |
| `assets/` | Planets, models, skies and voice lines, made from the Blender files |
| `vendor/` | three.js |
| `tools/` | The local web server, the voice recorder and a test driver |

## Credits

- Planets, ship, rover, rockets and astronauts: the Blender Space Collection, baked down for VR.
- 3D engine: [three.js](https://threejs.org) (MIT).
- Voices: made with the [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice model (Apache 2.0).
- Music and sound effects are made live by the game's own code.
