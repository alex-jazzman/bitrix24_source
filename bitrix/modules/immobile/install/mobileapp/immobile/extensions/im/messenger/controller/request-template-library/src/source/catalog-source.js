/**
 * @module im/messenger/controller/request-template-library/src/source/catalog-source
 */
jn.define('im/messenger/controller/request-template-library/src/source/catalog-source', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { RestMethod } = require('im/messenger/const/rest');
	const { EventType } = require('im/messenger/const');
	const { isGuestUnauthorized, handleGuestSessionTerminated } = require('im/messenger/lib/guest-session');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { LibrarySource, RefusalCode } = require('im/messenger/controller/request-template-library/src/source/types');

	const emptyCatalog = () => ({
		sections: {
			recent: [],
			frequent: [],
			favorite: [],
			personal: [],
			recommended: [],
		},
		clusters: [],
		items: {},
	});

	const refuse = () => ({ error: { code: RefusalCode.catalogUnavailable, message: '' } });

	class CatalogSource
	{
		#records = {};

		async picker({ source })
		{
			this.#requireSource(source);
			const point = new PerfPoint('IM Request Template Picker').start();
			try
			{
				const answer = await this.#request(RestMethod.aiAssistantApiRequestTemplatePicker, { source });
				if (answer.error)
				{
					return answer;
				}

				const catalog = emptyCatalog();
				for (const section of Object.keys(catalog.sections))
				{
					catalog.sections[section] = Type.isArray(answer.sections?.[section]) ? answer.sections[section] : [];
				}

				catalog.clusters = Type.isArray(answer.clusters) ? answer.clusters : [];
				catalog.items = Type.isPlainObject(answer.items) ? answer.items : {};
				this.#records = { ...catalog.items };

				return catalog;
			}
			finally
			{
				point.end();
			}
		}

		async search({ source, query })
		{
			this.#requireSource(source);
			const point = new PerfPoint('IM Request Template Search').start();
			try
			{
				const answer = await this.#request(RestMethod.aiAssistantApiRequestTemplateSearch, { source, query });
				if (answer.error)
				{
					return answer;
				}

				const items = Type.isPlainObject(answer.items) ? answer.items : {};
				this.#records = { ...this.#records, ...items };

				return { items, order: Type.isArray(answer.order) ? answer.order : [] };
			}
			finally
			{
				point.end();
			}
		}

		async record(id)
		{
			return this.#records[id] ?? null;
		}

		async instruction(id)
		{
			const answer = await this.#request(RestMethod.aiAssistantApiRequestTemplateGet, { id });
			if (answer.error)
			{
				return answer;
			}

			return Type.isString(answer.instruction) ? answer.instruction : refuse();
		}

		async create({ title, instruction })
		{
			return this.#write(RestMethod.aiAssistantApiRequestTemplateCreate, { title, instruction });
		}

		async update(id, { title, instruction })
		{
			return this.#write(RestMethod.aiAssistantApiRequestTemplateUpdate, { id, title, instruction });
		}

		async remove(id)
		{
			const answer = await this.#request(RestMethod.aiAssistantApiRequestTemplateDelete, { id });
			if (answer.error)
			{
				return answer;
			}

			if (!Type.isStringFilled(answer.id))
			{
				return refuse();
			}

			delete this.#records[id];

			return answer;
		}

		async toggleFavorite({ id })
		{
			const record = this.#records[id];
			if (!record)
			{
				return refuse();
			}

			const answer = await this.#request(RestMethod.aiAssistantApiRequestTemplateToggleFavorite, {
				id,
				isFavorite: !record.isFavorite,
			});
			if (answer.error)
			{
				return answer;
			}

			if (!Type.isStringFilled(answer.id) || !Type.isBoolean(answer.isFavorite))
			{
				return refuse();
			}

			this.#records[id] = { ...record, isFavorite: answer.isFavorite };

			return answer;
		}

		async #write(action, data)
		{
			const answer = await this.#request(action, data);
			if (answer.error)
			{
				return answer;
			}

			if (!Type.isStringFilled(answer.id))
			{
				return refuse();
			}

			this.#records[answer.id] = answer;

			return { item: answer };
		}

		async #request(action, data)
		{
			try
			{
				const response = await BX.ajax.runAction(action, { data });
				// an answer without a body is an refusal too: the action can come back with errors
				// beside a resolved promise, and then the refusal must be read the same way
				if (!Type.isPlainObject(response?.data))
				{
					return this.#refusal(action, response);
				}

				return response.data;
			}
			catch (errors)
			{
				const httpStatus = errors?.data?.ajaxRejectData?.xhr?.status;
				if (isGuestUnauthorized(httpStatus))
				{
					handleGuestSessionTerminated();
				}

				return this.#refusal(action, errors);
			}
		}

		/**
		 * @desc The single reading of a refusal: both the rejected promise and the resolved one
		 *       without a body come here, so the loss of availability is noticed on either path.
		 */
		#refusal(action, errors)
		{
			const error = Type.isArray(errors) ? errors[0] : errors?.errors?.[0];
			if (!Type.isStringFilled(error?.code))
			{
				return refuse();
			}

			if (
				error.code === RefusalCode.accessDenied
				&& (action === RestMethod.aiAssistantApiRequestTemplatePicker
					|| action === RestMethod.aiAssistantApiRequestTemplateSearch)
				&& MessengerParams.getImFeatures().isAiRequestTemplatesAvailable
			)
			{
				MessengerParams.updateExistingImFeatures({ isAiRequestTemplatesAvailable: false });
				MessengerEmitter.broadcast(EventType.messenger.imFeaturesUpdated, {
					name: 'isAiRequestTemplatesAvailable',
					value: false,
				});
			}

			return { error: { code: error.code, message: Type.isString(error.message) ? error.message : '' } };
		}

		#requireSource(source)
		{
			if (source !== LibrarySource.chatMobile)
			{
				throw new Error('CatalogSource: the catalog contract requires chat_mobile as the source');
			}
		}
	}

	module.exports = { CatalogSource };
});
