// The port of the voice of the page: the view layer declares what it needs, the composition root
// decides who satisfies it.
//
// The port takes a phrase already written out and never a code of one: the dictionary belongs to
// the view. How politely the phrase is said is fixed by the implementation: the list has no case in
// which cutting the speech of the reader short would be right.
export type ScreenReaderAnnouncer = {
	announce: (message: string) => void;
};

// The provider and the consumer live in different extensions, so the key is declared once here.
export const ScreenReaderAnnouncerKey = 'screenReaderAnnouncer';
