/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_const, booking_lib_apiClient, main_core) {
	'use strict';

	const VALUE_TYPE = 'WORK';
	const SONET_PARAMS = {
		REGISTER_SONET_EVENT: 'Y'
	};
	const MethodName = {
		AddFormattedName: 'crm.controller.integration.booking.contact.addFormattedName',
		ParseFormattedName: 'crm.controller.integration.booking.contact.parseFormattedName',
		CompanyAdd: 'crm.company.add',
		ContactAdd: 'crm.contact.add',
		CompanyGet: 'crm.company.get',
		ContactGet: 'crm.contact.get',
		GetCompanyContacts: 'crm.company.contact.items.get',
		CompanyUpdate: 'crm.company.update',
		ContactUpdate: 'crm.contact.update',
		DealContactGet: 'crm.deal.contact.items.get'
	};
	const RequestKey = {
		AddFormattedName: 'add_formatted_name',
		ParseName: 'parse_name_#id#',
		CompanyAdd: 'company_add_#id#',
		ContactAdd: 'contact_add_#id#',
		CompanyGet: 'company_get_#id#',
		ContactGet: 'contact_get_#id#',
		GetCompanyContacts: 'get_company_contacts',
		CompanyUpdate: 'company_update_#id#',
		ContactUpdate: 'contact_update_#id#',
		DealContactGet: 'deal_contact_get_#id#'
	};
	function getRequestKey(template, id = 0) {
		return template.replace('#id#', String(id));
	}

	function throwFirstError(result) {
		const errors = Object.values(result).map(answer => answer.answer.error?.error_description).filter(error => Boolean(error));
		if (main_core.Type.isArrayFilled(errors)) {
			throw new Error(String(main_core.Tag.render`<span>${errors[0]}</span>`.textContent));
		}
	}
	function readFormattedName(result) {
		return result[getRequestKey(RequestKey.AddFormattedName)].data();
	}

	function mapDtoToModel(clientDto) {
		if (!main_core.Type.isArrayFilled(Object.values(clientDto.data))) {
			return null;
		}
		return {
			id: clientDto.id,
			name: clientDto.data.name,
			image: clientDto.data.image,
			type: clientDto.type,
			phones: clientDto.data.phones,
			emails: clientDto.data.emails,
			isReturning: clientDto.isReturning,
			...(clientDto.data.isHidden === true ? {
				isHidden: true
			} : {})
		};
	}
	function mapCrmEntityToModel(data, entityCode) {
		if (!data?.ID) {
			return null;
		}
		const isCompany = entityCode === booking_const.CrmEntity.Company;
		return {
			id: Number(data.ID),
			name: isCompany ? data.TITLE : data.FORMATTED_NAME,
			image: isCompany ? data.LOGO?.showUrl : data.PHOTO?.showUrl,
			type: {
				module: booking_const.Module.Crm,
				code: entityCode
			},
			phones: data.PHONE?.map(({
				VALUE
			}) => VALUE) ?? [],
			emails: data.EMAIL?.map(({
				VALUE
			}) => VALUE) ?? []
		};
	}

	async function requestEntityById(id, entityCode) {
		const isCompany = entityCode === booking_const.CrmEntity.Company;
		const requestKey = getRequestKey(isCompany ? RequestKey.CompanyGet : RequestKey.ContactGet, id);
		const result = await booking_lib_apiClient.restClient.callBatch({
			[requestKey]: {
				method: isCompany ? MethodName.CompanyGet : MethodName.ContactGet,
				params: {
					id
				}
			},
			[getRequestKey(RequestKey.AddFormattedName)]: {
				method: MethodName.AddFormattedName,
				params: {
					fields: `$result[${requestKey}]`
				}
			}
		});
		return mapCrmEntityToModel(readFormattedName(result), entityCode);
	}

	function numbered(clients, offset) {
		return clients.map((client, position) => ({
			client,
			index: offset + position
		}));
	}
	function communications(values) {
		return values.map(VALUE => ({
			VALUE,
			VALUE_TYPE
		}));
	}
	function nameFields(index) {
		const requestKey = getRequestKey(RequestKey.ParseName, index);
		return {
			NAME: `$result[${requestKey}][NAME]`,
			SECOND_NAME: `$result[${requestKey}][SECOND_NAME]`,
			LAST_NAME: `$result[${requestKey}][LAST_NAME]`
		};
	}
	function communicationsToUpdate(client, getKeyTemplate) {
		const requestKey = getRequestKey(getKeyTemplate, client.id);
		const PHONE = [{
			ID: client.hasStoredPhone ? `$result[${requestKey}][PHONE][0][ID]` : undefined,
			VALUE: client.phones[0],
			VALUE_TYPE
		}];
		const EMAIL = [{
			ID: client.hasStoredEmail ? `$result[${requestKey}][EMAIL][0][ID]` : undefined,
			VALUE: client.emails[0],
			VALUE_TYPE
		}];
		return {
			PHONE: client.phones.length > 0 ? PHONE : undefined,
			EMAIL: client.emails.length > 0 ? EMAIL : undefined
		};
	}
	function parseNameMethods(contacts) {
		return Object.fromEntries(contacts.map(({
			client,
			index
		}) => [getRequestKey(RequestKey.ParseName, index), {
			method: MethodName.ParseFormattedName,
			params: {
				fields: {
					FORMATTED_NAME: client.name
				}
			}
		}]));
	}
	function companyAddMethods(companies) {
		return Object.fromEntries(companies.map((client, index) => [getRequestKey(RequestKey.CompanyAdd, index), {
			method: MethodName.CompanyAdd,
			params: {
				fields: {
					TITLE: client.name,
					PHONE: communications(client.phones),
					EMAIL: communications(client.emails)
				},
				params: SONET_PARAMS
			}
		}]));
	}
	function contactAddMethods(contacts, companies) {
		const COMPANY_ID = companies[0]?.id ?? `$result[${getRequestKey(RequestKey.CompanyAdd)}]`;
		return Object.fromEntries(contacts.map(({
			client,
			index
		}) => [getRequestKey(RequestKey.ContactAdd, index), {
			method: MethodName.ContactAdd,
			params: {
				fields: {
					COMPANY_ID: companies.length > 0 ? COMPANY_ID : undefined,
					...nameFields(index),
					PHONE: communications(client.phones),
					EMAIL: communications(client.emails)
				},
				params: SONET_PARAMS
			}
		}]));
	}
	function entityGetMethods(clients, methodName, keyTemplate) {
		return Object.fromEntries(clients.map(({
			id
		}) => [getRequestKey(keyTemplate, id), [methodName, {
			id
		}]]));
	}
	function companyUpdateMethods(companies) {
		return Object.fromEntries(companies.map(client => [getRequestKey(RequestKey.CompanyUpdate, client.id), {
			method: MethodName.CompanyUpdate,
			params: {
				id: client.id,
				fields: {
					TITLE: client.name,
					...communicationsToUpdate(client, RequestKey.CompanyGet)
				},
				params: SONET_PARAMS
			}
		}]));
	}
	function contactUpdateMethods(contacts) {
		return Object.fromEntries(contacts.map(({
			client,
			index
		}) => [getRequestKey(RequestKey.ContactUpdate, client.id), {
			method: MethodName.ContactUpdate,
			params: {
				id: client.id,
				fields: {
					...nameFields(index),
					...communicationsToUpdate(client, RequestKey.ContactGet)
				},
				params: SONET_PARAMS
			}
		}]));
	}
	function contactsToAddOffset(request) {
		return request.companiesToAdd.length + request.companiesToUpdate.length;
	}
	function buildSaveMethods(request) {
		const {
			companies,
			companiesToAdd,
			companiesToUpdate,
			contactsToAdd,
			contactsToUpdate
		} = request;
		const addedContacts = numbered(contactsToAdd, contactsToAddOffset(request));
		const updatedContacts = numbered(contactsToUpdate, contactsToAddOffset(request) + contactsToAdd.length);
		return {
			...parseNameMethods([...addedContacts, ...updatedContacts]),
			...companyAddMethods(companiesToAdd),
			...contactAddMethods(addedContacts, companies),
			...entityGetMethods(companiesToUpdate, MethodName.CompanyGet, RequestKey.CompanyGet),
			...companyUpdateMethods(companiesToUpdate),
			...entityGetMethods(contactsToUpdate, MethodName.ContactGet, RequestKey.ContactGet),
			...contactUpdateMethods(updatedContacts)
		};
	}
	function readAddedIds(request, result) {
		const offset = contactsToAddOffset(request);
		return {
			addedCompanyIds: request.companiesToAdd.map((client, index) => result[getRequestKey(RequestKey.CompanyAdd, index)].data()),
			addedContactIds: request.contactsToAdd.map((client, position) => result[getRequestKey(RequestKey.ContactAdd, offset + position)].data())
		};
	}

	class CrmClientService {
		fromDto(clientDto) {
			return mapDtoToModel(clientDto);
		}
		async saveMany(request) {
			try {
				const result = await booking_lib_apiClient.restClient.callBatch(buildSaveMethods(request));
				throwFirstError(result);
				return [null, readAddedIds(request, result)];
			} catch (error) {
				return [error, null];
			}
		}
		async getContactById(id) {
			try {
				return [null, await requestEntityById(id, booking_const.CrmEntity.Contact)];
			} catch (error) {
				return [error, null];
			}
		}
		async getCompanyById(id) {
			try {
				return [null, await requestEntityById(id, booking_const.CrmEntity.Company)];
			} catch (error) {
				return [error, null];
			}
		}
		async getLinkedContactByCompany(companyId) {
			try {
				const contactsKey = getRequestKey(RequestKey.GetCompanyContacts);
				const contactKey = getRequestKey(RequestKey.ContactGet);
				const result = await booking_lib_apiClient.restClient.callBatch({
					[contactsKey]: [MethodName.GetCompanyContacts, {
						id: companyId
					}],
					[contactKey]: {
						method: MethodName.ContactGet,
						params: {
							id: `$result[${contactsKey}][0][CONTACT_ID]`
						}
					},
					[getRequestKey(RequestKey.AddFormattedName)]: {
						method: MethodName.AddFormattedName,
						params: {
							fields: `$result[${contactKey}]`
						}
					}
				});
				return [null, mapCrmEntityToModel(readFormattedName(result), booking_const.CrmEntity.Contact)];
			} catch (error) {
				return [error, null];
			}
		}
		async getPrimaryContactIdByDeal(dealId) {
			try {
				const requestKey = getRequestKey(RequestKey.DealContactGet, dealId);
				const result = await booking_lib_apiClient.restClient.callBatch({
					[requestKey]: {
						method: MethodName.DealContactGet,
						params: {
							id: dealId
						}
					}
				});
				const contacts = result[requestKey].data();
				const primaryContact = contacts?.find(item => item.IS_PRIMARY === 'Y');
				return [null, primaryContact ? primaryContact.CONTACT_ID : null];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const crmClientService = new CrmClientService();

	exports.crmClientService = crmClientService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Const, BX.Booking.Lib, BX);
//# sourceMappingURL=crm-client.bundle.js.map
