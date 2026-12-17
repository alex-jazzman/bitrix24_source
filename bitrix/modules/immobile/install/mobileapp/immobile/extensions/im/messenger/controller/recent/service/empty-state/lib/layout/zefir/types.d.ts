declare type ZefirWelcomeScreenProps = {
	title: string,
	description: string,
	showArrow?: boolean,
	iconType: string,
};

declare type ZefirWelcomeScreenState = {
	geometryMode: boolean,
	showArrow: boolean,
	origin: { left: number, top: number } | null,
};

declare type WelcomeCreationGeometryRect = {
	x: number,
	y: number,
	width: number,
	height: number,
};

declare type WelcomeCreationGeometry = {
	version: 1,
	generation: number,
	ready: boolean,
	create: { visible: boolean, rect: WelcomeCreationGeometryRect | null },
	bgpt: { visible: boolean, rect: WelcomeCreationGeometryRect | null } | null,
	visibleBounds: WelcomeCreationGeometryRect | null,
};
