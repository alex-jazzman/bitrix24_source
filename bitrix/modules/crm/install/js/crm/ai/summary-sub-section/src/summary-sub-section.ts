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
export const SubSection = Object.freeze({
	LeadHeader: 'lead_details',
	LeadClientField: 'lead_client_field',
	DealClientField: 'deal_client_field',
	ContactHeader: 'contact_details',
	CompanyHeader: 'company_details',
	CallCard: 'call_card',
} as const);

export type SubSectionValue = typeof SubSection[keyof typeof SubSection];
