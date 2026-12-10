type OpenRouteComponentPresentation = {
	isModal?: () => boolean;
	getModalSettings?: () => Record<string, unknown>;
}

type OpenRouteComponentParams = {
	componentCode: string;
	/** Required: the screen settings are built from it. */
	rootWidget: {
		settings?: Record<string, unknown>;
		[key: string]: unknown;
	};
	context?: {
		presentation?: OpenRouteComponentPresentation;
		canOpenInDefault?: boolean;
		/** Legacy key of an older mobile core, kept as the fallback for canOpenInDefault. */
		deeplink?: boolean;
	};
	params?: Record<string, unknown>;
}

export { OpenRouteComponentParams, OpenRouteComponentPresentation };
