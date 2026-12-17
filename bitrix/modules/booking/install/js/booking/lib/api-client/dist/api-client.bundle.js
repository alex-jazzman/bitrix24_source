/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core) {
	'use strict';

	class ApiClient {
		#baseUrl;
		constructor(baseUrl = 'booking.api_v1.') {
			this.#baseUrl = baseUrl;
		}
		async get(endpoint, params = {}) {
			const response = await main_core.ajax.runAction(this.buildUrl(endpoint), {
				json: {
					method: 'GET',
					...params
				}
			});
			return this.handleResponse(response);
		}
		async post(endpoint, data = {}, options = {}) {
			const config = {
				json: data
			};
			if (options.navigation) {
				config.navigation = options.navigation;
			}
			const response = await main_core.ajax.runAction(this.buildUrl(endpoint), config);
			return this.handleResponse(response);
		}
		async put(endpoint, data = {}) {
			const response = await main_core.ajax.runAction(this.buildUrl(endpoint), {
				method: 'PUT',
				json: data
			});
			return this.handleResponse(response);
		}
		async delete(endpoint, params = {}) {
			const response = await main_core.ajax.runAction(this.buildUrl(endpoint, params), {
				method: 'DELETE'
			});
			return this.handleResponse(response);
		}
		buildUrl(endpoint, params = {}) {
			let url = `${this.#baseUrl}${endpoint}`;
			if (Object.keys(params).length > 0) {
				url += `?${new URLSearchParams(params).toString()}`;
			}
			return url;
		}
		handleResponse(response) {
			const {
				data,
				error
			} = response;
			if (error) {
				throw error;
			}
			return data;
		}
	}
	const apiClient = new ApiClient();

	class RestClient {
		async callBatch(methods) {
			if (Object.keys(methods).length === 0) {
				return {};
			}
			return new Promise(resolve => {
				this.#gateway().callBatch(methods, resolve);
			});
		}
		#gateway() {
			return window.BX.rest;
		}
	}
	const restClient = new RestClient();

	exports.ApiClient = ApiClient;
	exports.apiClient = apiClient;
	exports.restClient = restClient;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {}, BX);
//# sourceMappingURL=api-client.bundle.js.map
