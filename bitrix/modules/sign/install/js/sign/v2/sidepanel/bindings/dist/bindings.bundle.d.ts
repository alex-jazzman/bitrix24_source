/* eslint-disable */
type SidePanel = Pick<BX.SidePanel.SliderManager, 'bindAnchors'>;

declare namespace BX.Sign.V2.SidePanel {
	class SidePanelBindings {
		constructor(sidePanel: SidePanel);
		register(): void;
	}
}
