// The port of a call by a phone number: the view layer declares what it needs, the composition root
// decides who satisfies it.
//
// Nothing comes back. Whether a call can be started, and what to tell the reader when it cannot, is
// knowledge of the telephony and stays behind the port: the number goes over as the row holds it,
// null included.
export type PhoneCallStarter = {
	start: (phoneNumber: string | null) => void;
};

// The provider and the consumer live in different extensions, so the key is declared once here.
export const PhoneCallStarterKey = 'phoneCallStarter';
