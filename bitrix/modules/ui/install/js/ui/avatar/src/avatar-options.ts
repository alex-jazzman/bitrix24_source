export type AvatarOptions = {
	title?: string;
	userName?: string;
	initials?: string;
	userpicPath?: string;
	picPath?: string;
	size?: number;
	baseColor?: string;
	borderColor?: string;
	borderInnerColor?: string;
	events?: AvatarEvents;
};

export type AvatarEvents = {
	[eventName: string]: AvatarEventHandler;
};

export type AvatarEventHandler = (event: Event) => void;

export type SvgAttributes = {
	[name: string]: string | number;
};
