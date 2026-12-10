// Any other string is the default mode; the intersection keeps the known values in autocomplete
export type LoaderMode = 'inline' | 'custom' | (string & {});

export type LoaderOffset = {
	top?: string;
	left?: string;
};

export type LoaderOptions = {
	target?: Element | null;
	size?: number;
	color?: string;
	offset?: LoaderOffset;
	mode?: LoaderMode;
	strokeWidth?: number;
};
