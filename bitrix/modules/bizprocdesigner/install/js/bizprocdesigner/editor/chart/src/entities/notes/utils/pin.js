/**
 * The shape a note stands on the schema by: the drop of a pin and the point inside it the note is
 * pinned by. A marker of a saved note and the draft of one being written are the same pin, so the
 * two read the geometry from here instead of each keeping numbers of its own.
 *
 * The note is pinned by the tip and not by the corner of the box, so a pin stands exactly where the
 * pointer of the mode was aimed - the same two numbers are the hotspot of that pointer
 * (notes-layer.css).
 */

export const PIN_SIZE = 34;
export const PIN_TIP_X = 2;
export const PIN_TIP_Y = 32;
