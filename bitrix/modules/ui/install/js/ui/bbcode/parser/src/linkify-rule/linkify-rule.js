// How the reader links the addresses of a text: the converters that predict its links read the rule from here.

// The reader leaves the text inside these as it is.
export const UNLINKED_TAGS: Set<string> = new Set(['url', 'img', 'video', 'code', 'icode']);
