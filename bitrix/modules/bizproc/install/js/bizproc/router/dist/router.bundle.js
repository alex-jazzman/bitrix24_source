/* eslint-disable */
this.BX = this.BX || {};
(function (exports, sidepanel, main_core) {
	'use strict';

	/**
	 * The address the list of processes is opened at. It is answered from as well as opened at - a pass
	 * waiting for the list of a group tells that slider apart by this very address - so the address has one
	 * owner and both sides read it from here.
	 */
	const USER_PROCESSES_LIST_URL = '/bitrix/components/bitrix/bizproc.user.processes/';
	class Router {
		static #startSliderWidth = 970;
		static init() {
			if (top !== window) {
				top.BX.Runtime.loadExtension('bizproc.router').then(({
					Router: BizprocRouter
				}) => {
					BizprocRouter.init();
				}).catch(e => console.error(e));
				return;
			}
			this.#bind();
		}
		static #bind() {
			top.BX.SidePanel.Instance.bindAnchors({
				rules: [{
					condition: ['/rpa/task/'],
					options: {
						width: 580,
						cacheable: false,
						allowChangeHistory: false
					}
				}, {
					condition: ['/company/personal/bizproc/([a-zA-Z0-9\\.]+)/'],
					options: {
						cacheable: false,
						loader: 'bizproc:workflow-info',
						width: this.#detectSliderWidth()
					}
				}, {
					condition: ['/bitrix/components/bitrix/bizproc.storage.item.list/'],
					options: {
						width: this.#detectSliderWidth(),
						cacheable: false,
						allowChangeHistory: false
					}
				}, {
					condition: ['/bitrix/components/bitrix/bizproc.storage.list/'],
					options: {
						width: this.#detectSliderWidth(),
						cacheable: false,
						allowChangeHistory: false
					}
				}]
			});
		}
		static #detectSliderWidth() {
			if (window.innerWidth < 1500) {
				return null; // default slider width
			}
			return 1500 + Math.floor((window.innerWidth - 1500) / 3);
		}
		static #openSlider(url, options) {
			top.BX.Runtime.loadExtension('sidepanel').then(() => {
				BX.SidePanel.Instance.open(url, options);
			}).catch(response => console.error(response.errors));
		}
		static openWorkflowLog(workflowId) {
			const url = `/bitrix/components/bitrix/bizproc.log/slider.php?WORKFLOW_ID=${workflowId}`;
			const options = {
				width: this.#detectSliderWidth(),
				cacheable: false
			};
			this.#openSlider(url, options);
		}
		static openWorkflow(workflowId) {
			const url = `/company/personal/bizproc/${workflowId}/`;
			const options = {
				width: this.#detectSliderWidth(),
				cacheable: false,
				loader: 'bizproc:workflow-info'
			};
			this.#openSlider(url, options);
		}
		static openWorkflowTask(taskId, userId, sliderOptions = {}) {
			let url = `/company/personal/bizproc/${taskId}/`;
			if (userId > 0) {
				url += `?USER_ID=${userId}`;
			}
			const options = {
				width: this.#detectSliderWidth(),
				cacheable: false,
				loader: 'bizproc:workflow-info',
				...sliderOptions
			};
			this.#openSlider(url, options);
		}
		static openUserProcessesStart(options) {
			const sliderOptions = {
				width: this.#startSliderWidth,
				cacheable: false,
				loader: 'bizproc:start-process-page',
				...options
			};
			let url = '/bizproc/start/';
			if (options && options.requestMethod === 'get' && options.requestParams) {
				url = BX.Uri.addParam(url, options.requestParams);
			}
			this.#openSlider(url, sliderOptions);
		}

		/**
		 * The list of processes as a surface of its own: a group of similar processes is shown in it, limited
		 * to the group, with the group actions already on and every row marked. The section page of the list
		 * is not what opens here - the entry point of the component is, so the page of the portal keeps its
		 * own parameters.
		 *
		 * @param options.workflowIds The processes the list is limited to, no more than a page of them.
		 * @param options.taskIds The tasks the rows of the list stand for, where the group was put together
		 *   out of tasks. A row of the list is a process and shows one task of it, so a group of tasks says
		 *   which one; the row takes its own out of them by the identifier and needs no order of its own.
		 * @param options.groupAction The action the panel of the list opens with already chosen.
		 * @param options.preselectAll Whether every row of the list starts marked.
		 * @param options.maxGroupSize The largest group the list takes, as the component of the list names it.
		 */
		static openUserProcessesList(options) {
			const params = {};

			// The largest group the list is opened for belongs to that list - it is the largest page its grid
			// offers - and it is named by the component; the group travels in the address of the slider, which
			// the request line of a portal is not obliged to carry once it grows.
			const maxGroupSize = main_core.Text.toInteger(options?.maxGroupSize);
			if (Array.isArray(options?.workflowIds) && options.workflowIds.length > 0) {
				params.workflowIds = cutToGroup(options.workflowIds, maxGroupSize).join(',');
			}
			if (Array.isArray(options?.taskIds) && options.taskIds.length > 0) {
				params.taskIds = cutToGroup(options.taskIds, maxGroupSize).join(',');
			}
			if (main_core.Text.toInteger(options?.preselectAll) === 1 || options?.preselectAll === true) {
				params.preselectAll = 'Y';
			}
			if (options?.groupAction) {
				params.groupAction = options.groupAction;
			}
			const url = main_core.Uri.addParam(USER_PROCESSES_LIST_URL, params);
			this.#openSlider(url, {
				width: this.#detectSliderWidth(),
				cacheable: false,
				...options?.sliderOptions
			});
		}
		static openWorkflowStartList(options) {
			const sliderOptions = {
				width: this.#startSliderWidth,
				cacheable: false,
				loader: 'bizproc:start-process-page',
				...options
			};
			let url = '/bitrix/components/bitrix/bizproc.workflow.start.list/';
			if (options && options.requestMethod === 'get' && options.requestParams) {
				url = BX.Uri.addParam(url, options.requestParams);
			}
			this.#openSlider(url, sliderOptions);
		}
		static openWorkflowAutoStartParameters(options) {
			const sliderOptions = {
				width: 900,
				cacheable: false,
				allowChangeHistory: false,
				...options
			};
			let url = '/bitrix/components/bitrix/bizproc.workflow.start/';
			if (options && options.requestMethod === 'get' && options.requestParams) {
				url = BX.Uri.addParam(url, options.requestParams);
			}
			this.#openSlider(url, sliderOptions);
		}
		static openWorkflowChangeConstants(params) {
			const url = Router.#createEditConstantSlider(params);
			const sliderOptions = {
				width: 900,
				cacheable: false,
				allowChangeHistory: false
			};
			this.#openSlider(url, sliderOptions);
		}
		static #createEditConstantSlider(params) {
			let url = main_core.Uri.addParam('/bitrix/components/bitrix/bizproc.workflow.start/', {
				sessid: main_core.Loc.getMessage('bitrix_sessid'),
				action: 'CHANGE_CONSTANTS'
			});
			const templateId = main_core.Text.toInteger(params.templateId);
			if (templateId > 0) {
				url = main_core.Uri.addParam(url, {
					templateId
				});
			}
			if (params.signedDocumentType) {
				url = main_core.Uri.addParam(url, {
					signedDocumentType: params.signedDocumentType
				});
			}
			return url;
		}
		static openStorageEdit(options) {
			const sliderOptions = {
				width: this.#startSliderWidth,
				cacheable: false,
				...options
			};
			let url = '/bitrix/components/bitrix/bizproc.storage.edit/';
			if (options && options.requestMethod === 'get' && options.requestParams) {
				url = BX.Uri.addParam(url, options.requestParams);
			}
			this.#openSlider(url, sliderOptions);
		}
		static openStorageFieldList(options) {
			const sliderOptions = {
				width: this.#detectSliderWidth(),
				cacheable: false,
				...options
			};
			let url = '/bitrix/components/bitrix/bizproc.storage.field.list/';
			if (options && options.requestMethod === 'get' && options.requestParams) {
				url = BX.Uri.addParam(url, options.requestParams);
			}
			this.#openSlider(url, sliderOptions);
		}
		static openStorageFieldEdit(options) {
			const sliderOptions = {
				width: this.#startSliderWidth,
				cacheable: false,
				...options
			};
			let url = '/bitrix/components/bitrix/bizproc.storage.field.edit/';
			if (options && options.requestMethod === 'get' && options.requestParams) {
				url = BX.Uri.addParam(url, options.requestParams);
			}
			this.#openSlider(url, sliderOptions);
		}
		static openStorageList(options) {
			const sliderOptions = {
				width: this.#detectSliderWidth(),
				cacheable: false,
				...options
			};
			const url = '/bitrix/components/bitrix/bizproc.storage.list/';
			this.#openSlider(url, sliderOptions);
		}
		static openStorageItemList(options) {
			const sliderOptions = {
				width: this.#startSliderWidth,
				cacheable: false,
				...options
			};
			let url = '/bitrix/components/bitrix/bizproc.storage.item.list/';
			if (options && options.requestMethod === 'get' && options.requestParams) {
				url = BX.Uri.addParam(url, options.requestParams);
			}
			this.#openSlider(url, sliderOptions);
		}
	}

	/** Keeps a group within the ceiling the list named; a ceiling of nothing at all bounds nothing. */
	function cutToGroup(values, maxGroupSize) {
		return maxGroupSize > 0 ? values.slice(0, maxGroupSize) : values;
	}

	exports.Router = Router;
	exports.USER_PROCESSES_LIST_URL = USER_PROCESSES_LIST_URL;

})(this.BX.Bizproc = this.BX.Bizproc || {}, BX, BX);
//# sourceMappingURL=router.bundle.js.map
