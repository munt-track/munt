# Brakeless roadmap
User feedback always comes first. Then, most valuable first:
1. Smoothness on the player's own device: which device it is, and the frame rate and level the pause screen shows after a ride
2. First person triangles: people and parked cars up close are most of what is left; trees in the mirror next
3. Sound balance by ear, once someone has listened

## Done
- First person view
- Momentum crashes, off-centre hits, car body roll, braking weight transfer, brake lamps and indicators
- Detailed close-up cars, walking pedestrians, textured asphalt, paving and facades
- Traffic: signalled lane changes, turn lanes, pulling over for sirens, bus stops, double-parked vans, stopping for people
- Pedestrians: crosswalks, waiting at lights, jaywalkers, diving clear and getting back up
- Police: PIT attempts you can dodge, box-ins you can break, fishtailing on contact, radio captions with real street names
- Rain: showers that pass, wet grip, mirrored streets with puddles, umbrellas, thunder, 25% more pay; daily races stay dry
- Reckless pass (user feedback): rideable markets, arcades and garages through blocks, hood vaults and roof bounces, hop, tailwhip, bigger and more ramps, breakable street props, pile-ups, explosions, skids that go where you point, more speed, smoke and fire, sun rays, reflective paint, damp streets, cinematic bars
- Landmarks: 29 famous buildings with their real footprints, heights and silhouettes, always loaded so they show above the haze; each is found once for $300, with dots on the minimap and a count on the end screen
- Bike feel: weight shift, boost wheelies, landing and kerb give, leaning into corners, real manhole covers and steel plates, short catchable slips on wet steel and paint (never during a skid)
- Real look (user sent a video on hyperrealistic 3D): photographed sunset sky lighting everything, shadows from the whole city, scanned brick, stone, asphalt, sidewalk and props, recessed windows with rooms behind them, lit shops with signs, lofted cars with real reflections, leafy trees, fire escapes, street lights, rounder people, film-style colour
- Lighter drawing: each ground pixel shaded once, simple far cars and trees, nothing drawn behind beyond the mirror, faster adapting, Graphics button (Auto, Fast, Best) with the frame rate on the pause screen
- Sound: tyre and chain with speed, four nearest engines with left/right and doppler, whoosh off passing and parked cars, sirens from a direction, echo in markets and garages
- New cars: smooth bodies with real wheel arches, sharp glass, lamps, grilles and door gaps, seats and drivers behind the windows, police livery, crumpling, scrapes, cracked glass and dead headlights where they were hit; shop signs no longer speckle
- Time of day: a ride runs from sunset into night and on to a misty dawn (twelve minutes a cycle; new rides start at sunset, night or dawn in turn, races stay at sunset). Street lamps, headlights, sirens and fires really light the road, walls, cars and people; windows come on one by one; moon and stars; lamp arms now point over the road
- Buses, trucks and police motorcycles: city bus with kerbside doors, route sign, seats and passengers (lit at night), box truck with a real cab and lettering, police motorcycle with a properly built rider; buses and trucks dent; plainer, cleaner asphalt
- People: sculpted bodies and faces, seven kinds of hair and hats, coats, T-shirts, skirts, shorts, backpacks, totes and phones, no two alike; hips, knees and ankles that bend, strides matched to the ground covered so feet stay planted, a real run, arms out when diving clear, umbrellas held in the hand
- Sound: a tune for each hour (sunset, a slower one at night, a brighter one at dawn; the drums tighten when the police close in), streets that echo, city rumble, voices near people, far horns, trains and sirens, birds at dawn, music that dips for big hits, and a mix that carries on small speakers instead of being almost all bass
- Rider and bike: vented helmet, gaiter, folded jacket, flap bag with tape and lamp, gloves on the grips; laced wheels, cranks, chain, pedals with the feet on them; looks into corners, works the bars when sprinting, and is thrown about in a crash; fewer pieces to draw than before
- Smoothness: nothing is compiled during a ride any more (23 shaders were), new blocks are built a couple of milliseconds at a time, seven drawing levels chosen by timing real frames before the first ride, then held by the average frame time and remembered
- Street life: pairs of people talking, guests at cafe tables who jump up when you ride through, dogs on leads
- Lighter frames with the same picture: people, cars, props and arcades out of sight are skipped, the wet-street reflection leaves out the ground, the rider is 15 pieces instead of 47 and the cockpit 2 instead of 37, and the street's own thinking runs once a frame
- Cockpit: gloves with knuckle guards, fingers and thumb round the grips, sleeves, watch, stem, headset, light, fork and spoked wheel; bars turn about the headset; hands let go and catch in a barspin
- First person draws half the pieces it did two updates ago: far cars are simpler, and gutters, kerbs and markings stop where you can no longer see them
- Air tricks: tailwhip (skid), barspin (skid and steer), superman (skid and boost), mixed for more; landing halfway through one costs speed and the pay; tricks off a flat hop pay less; a goal for tricks landed
- Faster again: the mirror and the wet street take turns and show plainer cars and people (a third of the triangles), far buses, trucks and cafe tables are simple shapes
- Never stuck: a rider wedged against a car or lost in a gap between buildings gets back to the open street within a couple of seconds (not while the police hold you)
- Packages with rules: fragile (knocks cost it), hot food (tight clock), on camera (land three tricks), stolen (police want it back); each pays more when it goes right; the first drop is plain and races stay plain
- Jump camera: from overhead, a real jump swoops the view down beside the rider and back up before landing (off when reduced motion is on)
- Lighter shadows: close cars and people cast the shadow of their plainer copy, which looks the same
- Spike strips from heat 3: hop them or take the gap for money, ride over and you are on the rim for seven seconds (or until the next drop); police who follow spin out on their own strip
- Lighter shapes, same picture to the pixel: cars, people, props, trees and the rider share their corners (about half the corner work in a busy frame), and park paths are only drawn where you can see them
