// The port of the profile of a participant: the view layer declares what it needs, the composition
// root decides who satisfies it.
export type UserProfileOpener = {
	// the address of the card, so that a name stays a real link
	linkOf: (userId: number) => string;
	open: (userId: number) => void;
};

// The provider and the consumer live in different extensions, so the key is declared once here.
export const UserProfileOpenerKey = 'userProfileOpener';
