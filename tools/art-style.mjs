/* The shared look of every generated AkinerGames image (tools/ART.md). gen-art.mjs appends styleFor(kind) to
   each prompt, so the games match each other and the code-drawn cel-shaded parts (AG.cel) around them. */
export const STYLE = 'Art style: bold cartoon mobile-game art in a Western comic book style, clean thick black ink outlines, ' +
  'rich cel-shaded flat colours with hard-edged shadow shapes, bright saturated playful palette, crisp, highly detailed, 8k.';

export const ANATOMY = 'Every character has two clear, matching, well-drawn eyes with irises and pupils, two arms, two hands and two legs; ' +
  'nothing passes through anything else.';

export const NO_TEXT = 'No text, no letters, no numbers, no logos, no signatures, no watermark, no UI.';

const KIND = {
  bg: 'Wide game background scene, no characters in the foreground, no UI. Keep the composition simple and readable behind gameplay.',
  sprites: 'Game sprite sheet: a 3 by 3 grid of nine separate sprites on a plain flat pure white background (#FFFFFF). ' +
    'Each sprite sits centred in its own equal cell with wide empty white space around it; nothing touches or crosses the cell ' +
    'borders. No grid lines, no frames, no cast shadows on the ground, no background scenery, no white glow or halo around sprites.',
  frames: 'Game animation sprite sheet: the frames sit in a grid of equal cells on a plain flat pure white background (#FFFFFF), ' +
    'read left to right, top to bottom. The same character at the same size, scale and viewpoint in every frame, centred in its ' +
    'cell with wide empty white space around it; only the pose changes between frames, forming a smooth loop. No grid lines, no frames, no shadows.',
  object: 'One single game sprite centred on a plain flat pure white background (#FFFFFF), with wide empty white space around it. ' +
    'No ground, no cast shadow, no background scenery.'
};

/* spec.characters === false (an effect or object-only sheet) leaves out the anatomy line, which otherwise
   tempts the model to add a character */
export function styleFor(kind, spec) {
  const noChar = spec && spec.characters === false;
  return [KIND[kind] || '', STYLE, noChar ? 'Draw only the objects described: no people, no characters, no creatures.' : ANATOMY, NO_TEXT]
    .filter(Boolean).join('\n');
}
