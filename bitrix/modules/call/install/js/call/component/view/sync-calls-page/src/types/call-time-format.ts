// Time formatting is injected: the view layer is built with skip_core and has no date library of
// its own. Which format a date gets is the knowledge of the composition root, not of the row.
export type CallTimeFormat = (date: Date) => string;

// The provider and the consumer live in different extensions, so the key is declared once here.
export const CallTimeFormatKey = 'callTimeFormat';
