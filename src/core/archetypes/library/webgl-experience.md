---
id: webgl-experience
---

## The world

Born in the demo scene, raised in the WebGL agencies of the 2010s — studios like Active Theory and Lusion, half dev shop, half render farm. It belongs to game engines repurposed for the browser, to the moment a lit product spins in a `<canvas>` and the room goes quiet. Its ancestors are CD-ROMs, Flash microsites, PlayStation attract modes; its spiritual home is Bruno Simon's drivable portfolio, where the navigation IS the site. There is no page here. There is a place.

## Materials & light

Everything sits in a void — near-black fog, not pure #000, so depth reads as falloff rather than a wall. Against it: emissive neon that blooms in postprocessing, matte low-poly surfaces catching a single key light, glowing wireframes, fresnel rim lighting on glass. The medium's own artifacts are the texture: film grain from the composite pass, chromatic fringing, the halo bloom puts around anything past 1.0 luminance, fog banding a dither pass barely tames. Light behaves like a render, not a photograph — shadows optional, reflections cubemapped lies, and that's the charm.

## Type & composition

Type lives inside the scene, never on top of it: billboards that turn to face the camera, CSS3D panels bolted to geometry, extruded text meshes casting shadows like any other object. The composition is the camera — a full-bleed viewport, no DOM chrome, hierarchy expressed as distance and focus rather than font size. The only 2D survivors are a cursor hint and a scroll affordance, apologetic in a corner. When type must be read, the camera dollies to it; the user is walked to the words.

## Signature moments

The loading sequence as overture: a percentage counter that becomes the scene's first object, geometry assembling as assets stream in. The scroll-driven dolly: the wheel drives the camera along a spline past vignettes in fog. The graspable product: the thing being sold as a 3D object you orbit, its billboard label fading in when you slow down. The physics toy — a Bruno-Simon-style object you knock around, discovering the menu was rubble all along. The threshold pass: the camera flies through a doorway, fog color crossfading to a new chapter. The idle drift: stillness sends the camera into slow orbit until input snaps it back.

## Ways this world varies

Museum-void: near-monochrome, one spotlight per artifact, dolly on rails, reverent pacing — product as sculpture. Arcade-neon: saturated emissives, physics, score-counter energy — the site as toy. Atmospheric-cinematic: heavy fog, grain, depth of field, slow lens language in the mode of Lusion — mood over legibility. Wireframe-schematic: unlit line geometry, blueprint teals on void, measurement callouts — a technical drawing that occasionally solidifies.

## What mediocre executions get wrong

A spinning centerpiece with a normal DOM website around it — decoration, not a world. Unconstrained orbit controls that let users flip the scene and get lost. Bloom cranked until everything smears. A blank canvas on weak GPUs instead of a composed static frame. HTML type slapped over the canvas, breaking the fiction the archetype exists to keep.

## Copy voice

Words here are sparse stage directions, lowercase-confident, trusting the scene to persuade. "scroll to begin." "drag to look around." A product line reads like a plaque in the dark: "Forged in one piece. Turn it over."
