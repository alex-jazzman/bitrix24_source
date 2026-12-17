/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_crmClient) {
	'use strict';

	function assignAddedIds(clients, addedIds) {
		for (const [index, client] of clients.entries()) {
			client.id = addedIds[index];
		}
	}

	function storedClient(clientData) {
		return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Clients}/getByClientData`](clientData);
	}

	function isClientToUpdate(client) {
		if (!client.id) {
			return false;
		}
		const currentClient = storedClient(client);
		return client.name !== currentClient.name || client.phones[0] !== currentClient.phones[0] || client.emails[0] !== currentClient.emails[0];
	}
	function categorizeClients(clients) {
		const companies = clients.filter(client => client.type.code === booking_const.CrmEntity.Company);
		const contacts = clients.filter(client => client.type.code === booking_const.CrmEntity.Contact);
		return {
			companies,
			companiesToAdd: companies.filter(client => !client.id),
			companiesToUpdate: companies.filter(client => isClientToUpdate(client)),
			contactsToAdd: contacts.filter(client => !client.id),
			contactsToUpdate: contacts.filter(client => isClientToUpdate(client))
		};
	}

	async function getEntityById(params) {
		const {
			id,
			entityCode
		} = params;
		try {
			const [lookupError, entity] = entityCode === booking_const.CrmEntity.Company ? await booking_infrastructure_service_crmClient.crmClientService.getCompanyById(id) : await booking_infrastructure_service_crmClient.crmClientService.getContactById(id);
			if (lookupError !== null) {
				throw lookupError;
			}
			if (entity === null) {
				return undefined;
			}
			await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Clients}/upsert`, entity);
			return entity;
		} catch (error) {
			console.error(`ClientFeature: getEntityById error for ${entityCode}`, error);
			return undefined;
		}
	}

	function toAdd(client) {
		return {
			name: client.name,
			phones: client.phones,
			emails: client.emails
		};
	}
	function toUpdate(client) {
		const currentClient = storedClient(client);
		return {
			id: client.id,
			name: client.name,
			phones: client.phones,
			emails: client.emails,
			hasStoredPhone: Boolean(currentClient.phones[0]),
			hasStoredEmail: Boolean(currentClient.emails[0])
		};
	}

	class ClientFeature {
		async saveMany(clients) {
			try {
				const [error, data] = await this.#requestSaveMany(clients);
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Clients}/upsertMany`, data);
				return {
					clients: data.map(({
						id,
						type
					}) => ({
						id,
						type
					}))
				};
			} catch (error) {
				console.error('ClientFeature: saveMany error', error);
				return {
					error: error
				};
			}
		}
		async getLinkedContactByCompany(companyData) {
			const company = storedClient(companyData);
			company.contactId ??= await this.#requestLinkedContactId(companyData);
			await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Clients}/update`, {
				id: company.id,
				client: company
			});
			return this.getContactById(company.contactId);
		}
		async getContactById(id) {
			const contact = booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Clients}/getByClientData`]({
				id,
				type: {
					module: booking_const.Module.Crm,
					code: booking_const.CrmEntity.Contact
				}
			});
			return contact || getEntityById({
				id,
				entityCode: booking_const.CrmEntity.Contact
			});
		}
		async getCompanyById(id) {
			return getEntityById({
				id,
				entityCode: booking_const.CrmEntity.Company
			});
		}
		async getLinkedContactByDeal(id) {
			const [error, primaryContactId] = await booking_infrastructure_service_crmClient.crmClientService.getPrimaryContactIdByDeal(id);
			if (error !== null) {
				console.error('ClientFeature: getLinkedContactByDeal error', error);
				return undefined;
			}
			return primaryContactId ? this.getContactById(primaryContactId) : undefined;
		}
		async #requestSaveMany(clients) {
			const {
				companies,
				companiesToAdd,
				companiesToUpdate,
				contactsToAdd,
				contactsToUpdate
			} = categorizeClients(clients);
			const [error, saved] = await booking_infrastructure_service_crmClient.crmClientService.saveMany({
				companies: companies.map(({
					id
				}) => ({
					id
				})),
				companiesToAdd: companiesToAdd.map(client => toAdd(client)),
				companiesToUpdate: companiesToUpdate.map(client => toUpdate(client)),
				contactsToAdd: contactsToAdd.map(client => toAdd(client)),
				contactsToUpdate: contactsToUpdate.map(client => toUpdate(client))
			});
			if (error !== null) {
				return [error, null];
			}
			assignAddedIds(companiesToAdd, saved.addedCompanyIds);
			assignAddedIds(contactsToAdd, saved.addedContactIds);
			return [null, clients];
		}
		async #requestLinkedContactId(company) {
			try {
				const [error, client] = await booking_infrastructure_service_crmClient.crmClientService.getLinkedContactByCompany(company.id);
				if (error !== null) {
					throw error;
				}
				if (client === null) {
					return 0;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Clients}/upsert`, client);
				return client.id;
			} catch (error) {
				console.error('ClientFeature: loadLinkedContactByCompany error', error);
				return 0;
			}
		}
	}
	const clientFeature = new ClientFeature();

	exports.clientFeature = clientFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=client.bundle.js.map
