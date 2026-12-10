/* eslint-disable */
declare global {
	namespace BX.UI {
		type TooltipBalloonParams = {
			userId: string;
			node: HTMLElement;
			loader?: string | null;
			version?: number | string;
		};

		type TooltipInfo = {
			RESULT: {
				Name: string;
				Position: string;
				Card: string;
				Photo: string;
				Toolbar: string;
				Toolbar2: string;
				Scripts?: string[];
			};
		};

		type TooltipAnchorParams = {
			entityType?: string;
			entityId?: string | number;
			[key: string]: unknown;
		};

		type TooltipDataResponse = {
			data: {
				user: TooltipUserData;
				currentUserPerms: {
					operations: Record<string, boolean>;
					[key: string]: unknown;
				};
			};
		};

		type TooltipUserData = {
			id: string | number;
			active: boolean;
			nameFormatted: string;
			photo: string;
			position: string;
			cardFields: Record<string, {
				name: string;
				value: string;
			}>;
			detailUrl: string;
			hasBirthday: boolean;
			hasHonour: boolean;
			hasAbsence: boolean;
		};

		class Tooltip {
			private static disabled;
			static tooltipsList: Record<string, TooltipBalloon>;
			static disable(): void;
			static enable(): void;
			static getDisabledStatus(): boolean;
			static getLoader(): string;
			static getIdPrefix(): string;
		}

		class TooltipBalloon {
			node: HTMLElement;
			private userId;
			private loader;
			private version;
			private tracking;
			private active;
			private width;
			private height;
			private realAnchor;
			private coordsLeft;
			private coordsTop;
			private anchorRight;
			private anchorTop;
			private hMirror;
			private vMirror;
			private rootClassName;
			private INFO;
			private DIV;
			private ROOT_DIV;
			private params;
			private trackMouseHandle;
			private tickTimeout;
			private loadError;
			private elCoords;
			private classNameAnim;
			private classNameFixed;
			constructor(params: TooltipBalloonParams);
			init(params: TooltipBalloonParams): void;
			create(): void;
			destroy(): void;
			private readAnchorAttributes;
			private parseAnchorParams;
			private handleSliderOpen;
			onSliderOpen(): void;
			startTrackMouse(): void;
			private handleClick;
			private handleMouseOut;
			stopTrackMouse(): void;
			trackMouse(e: MouseEvent): void;
			tickTimer(): void;
			hideTooltip(): void;
			showOpacityEffect(bFade: number): void;
			showTooltip(): void;
			private failLoading;
			adjustPosition(): void;
			insertData(data: TooltipInfo | string | null): void;
			private getCardPart;
		}
	}
}

export {};
