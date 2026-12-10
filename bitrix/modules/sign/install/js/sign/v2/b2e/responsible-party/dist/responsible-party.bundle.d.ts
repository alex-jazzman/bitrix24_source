/* eslint-disable */
type ResponsiblePartyOptions = {
	context?: string;
};

type ResponsiblePartyValue = {
	entityType: string | null;
	entityId: number | null;
	taskEnabled: boolean;
	taskDeadlineDays: number | null;
};

declare namespace BX.Sign.V2.B2e {
	/**
	 * The responsible does the work after the decision of the representative, so a role is allowed here
	 * and is resolved into a person when the document is sent. The task term is counted in days.
	 */
	class ResponsibleParty {
		constructor(options?: ResponsiblePartyOptions);
		getLayout(): HTMLElement;
		load(value: ResponsiblePartyValue): void;
		reset(): void;
		getValue(): ResponsiblePartyValue;
		validate(): boolean;
	}
}
