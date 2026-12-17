/* eslint-disable */
type SubSectionValue = typeof BX.Crm.AI.SubSection[keyof typeof BX.Crm.AI.SubSection];

declare namespace BX.Crm.AI {
	/**
	 * The place the summary of a client is launched from. The value goes to analytics as is, so a new
	 * place gets its own entry here and never reuses a neighbour one.
	 *
	 * The list lives in an extension of its own because it has two kinds of reader and nothing else in
	 * common with either: the buttons of the detail headers are built in PHP and read it at run time as
	 * `BX.Crm.AI.SubSection`, while the tab of the call window reads it as a module. A tab that took the
	 * list from `crm.ai.summary-launch` would carry the whole launch - and its notifications and live
	 * region with it - into the window of every call for the sake of one string.
	 */
	const SubSection: Readonly<{
		readonly LeadHeader: "lead_details";
		readonly LeadClientField: "lead_client_field";
		readonly DealClientField: "deal_client_field";
		readonly ContactHeader: "contact_details";
		readonly CompanyHeader: "company_details";
		readonly CallCard: "call_card";
	}>;
}
