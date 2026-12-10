/* eslint-disable */
type SummaryLaunchOptions = {
	entityTypeId: number;
	entityId: number;
	subSection: BX.Crm.AI.SubSectionValue;
};

declare namespace BX.Crm.AI {
	/**
	 * The single point the interface of CRM opens the summary of the client from: the button of a
	 * detail header launches the summary by itself.
	 */
	class SummaryLaunch {
		static launch(options: SummaryLaunchOptions): Promise<void>;
	}
}
