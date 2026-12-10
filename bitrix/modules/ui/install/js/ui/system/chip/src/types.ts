export type ChipImage = {
	src: string;
	alt?: string;
};

export type ChipProps = {
	size?: string;
	design?: string;
	icon?: string | null;
	iconColor?: string | null;
	iconBackground?: string | null;
	image?: ChipImage | null;
	images?: ChipImage[];
	text?: string | null;
	rounded?: boolean;
	collapsed?: boolean;
	withClear?: boolean;
	dropdown?: boolean;
	lock?: boolean;
	compact?: boolean;
	trimmable?: boolean;
};
