/* eslint-disable */
declare global {
	namespace BX.Vibecodeconnector {
		type RootWindow = {
			[ANCHORS_BOUND_FLAG]?: boolean;
		};

		function bindAppPageAnchors(): boolean;

		function bindAppPageAnchorsTo(rootWindow: RootWindow | null, sliderManager: BX.SidePanel.SliderManager | null): boolean;
	}
}

declare const ANCHORS_BOUND_FLAG = "vibecodeconnectorAppPageAnchorsBound";

export {};
