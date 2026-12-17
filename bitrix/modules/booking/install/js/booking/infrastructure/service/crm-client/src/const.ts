export const VALUE_TYPE = 'WORK';

export const SONET_PARAMS = { REGISTER_SONET_EVENT: 'Y' } as const;

export const MethodName = {
	AddFormattedName: 'crm.controller.integration.booking.contact.addFormattedName',
	ParseFormattedName: 'crm.controller.integration.booking.contact.parseFormattedName',
	CompanyAdd: 'crm.company.add',
	ContactAdd: 'crm.contact.add',
	CompanyGet: 'crm.company.get',
	ContactGet: 'crm.contact.get',
	GetCompanyContacts: 'crm.company.contact.items.get',
	CompanyUpdate: 'crm.company.update',
	ContactUpdate: 'crm.contact.update',
	DealContactGet: 'crm.deal.contact.items.get',
} as const;

export const RequestKey = {
	AddFormattedName: 'add_formatted_name',
	ParseName: 'parse_name_#id#',
	CompanyAdd: 'company_add_#id#',
	ContactAdd: 'contact_add_#id#',
	CompanyGet: 'company_get_#id#',
	ContactGet: 'contact_get_#id#',
	GetCompanyContacts: 'get_company_contacts',
	CompanyUpdate: 'company_update_#id#',
	ContactUpdate: 'contact_update_#id#',
	DealContactGet: 'deal_contact_get_#id#',
} as const;

export function getRequestKey(template: string, id: number = 0): string
{
	return template.replace('#id#', String(id));
}
