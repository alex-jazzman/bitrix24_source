export type ClientRegistrationOptions = {
};

export type VibeofficeBoxState = {
	box: boolean,
	managed: boolean,
	hostId: ?string,
	domain: ?string,
	requestDomain: string,
	keyState: 'none' | 'issued' | 'confirmed',
	activated: boolean,
	enabled: boolean,
	customServerSelected: boolean,
	localOverride: boolean,
	hasStoredRegistration: boolean,
	previousUntil: ?number,
};

export type VibeofficeProbe = {
	ok: boolean,
	reason: ?string,
	status: ?number,
};

export type VibeofficeResult = {
	state: VibeofficeBoxState,
	probe: ?VibeofficeProbe,
};

export type VibeofficeError = {
	code: string,
	data: Object,
};
