export type TooltipBalloonParams = {
	userId: string,
	node: HTMLElement,
	loader?: string | null,
	version?: number | string,
};

export type TooltipAnchorParams = {
	entityType?: string,
	entityId?: string | number,
	[key: string]: unknown,
};

export type TooltipUserData = {
	id: string | number,
	active: boolean,
	nameFormatted: string,
	photo: string,
	position: string,
	cardFields: Record<string, { name: string, value: string }>,
	detailUrl: string,
	hasBirthday: boolean,
	hasHonour: boolean,
	hasAbsence: boolean,
};

export type TooltipDataResponse = {
	data: {
		user: TooltipUserData,
		currentUserPerms: {
			operations: Record<string, boolean>,
			[key: string]: unknown,
		},
	},
};

export type TooltipInfo = {
	RESULT: {
		Name: string,
		Position: string,
		Card: string,
		Photo: string,
		Toolbar: string,
		Toolbar2: string,
		Scripts?: string[],
	},
};

export type TrackPoint = {
	x: number,
	y: number,
	time?: boolean | number,
};

export type ElementCoords = {
	top: number,
	left: number,
	right: number,
	bottom: number,
	width: number,
	height: number,
};

export type TooltipFailedResponse = {
	errors?: Array<{ code?: string, message?: string }>,
} | null | undefined;
