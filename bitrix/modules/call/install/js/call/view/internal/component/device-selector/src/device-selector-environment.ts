export type EnvironmentCall = {
	provider?: string;
	useMediaServer?: boolean;
};

export type DeviceSelectorEnvironment = {
	getCurrentCall(): EnvironmentCall | null;
	isVideoQualityAvailable(call: EnvironmentCall | null): boolean;
	startSelfTest(): void;
	openBackgroundDialog(): void;
};
