/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core) {
	'use strict';

	class TaskCopilotReadonly {
		#params;
		#layout;
		#copilotLoaded;
		#copilotContextMenu;
		#copilotShown;
		constructor(params) {
			this.#params = params;
			this.#layout = {};
			if (this.#params.enabledBySettings) {
				void this.#createCopilot();
			}
			main_core.Dom.append(this.#render(), this.#params.container);
		}
		#render() {
			this.#layout.button = main_core.Tag.render`
			<span class="task-detail-extra-copilot-readonly">
				<a>${main_core.Loc.getMessage('TASKS_TASK_BUTTON_COPILOT')}</a>
			</span>
		`;
			main_core.Event.bind(this.#layout.button, 'mousedown', this.#onButtonMouseDown.bind(this));
			main_core.Event.bind(this.#layout.button, 'click', this.#onButtonClick.bind(this));
			return this.#layout.button;
		}
		async #createCopilot() {
			const {
				CopilotContextMenu
			} = await main_core.Runtime.loadExtension('ai.copilot');
			const options = {
				moduleId: this.#params.copilotParams.moduleId,
				contextId: this.#params.copilotParams.contextId,
				category: this.#params.copilotParams.category,
				feature: this.#params.copilotParams.feature,
				bindElement: this.#getBindElement(),
				angle: true,
				extraResultMenuItems: [{
					code: 'insert-into-comment',
					text: main_core.Loc.getMessage('TASKS_TASK_BUTTON_COPILOT_COPY_INTO_COMMENT'),
					command: () => {
						const resultText = this.#copilotContextMenu.getResultText();
						this.#copilotContextMenu.hide();
						this.#copyIntoComment(resultText);
					}
				}, {
					code: 'insert-into-new-task',
					text: main_core.Loc.getMessage('TASKS_TASK_BUTTON_COPILOT_COPY_INTO_NEW_TASK'),
					command: () => {
						const resultText = this.#copilotContextMenu.getResultText();
						this.#copilotContextMenu.hide();
						this.#copyIntoNewTask(resultText);
					}
				}]
			};
			this.#copilotContextMenu = new CopilotContextMenu(options);
			try {
				await this.#copilotContextMenu.init();
				this.#copilotLoaded = true;
			} catch (e) {
				console.error('Failed to init copilot', e);
			}
		}
		#onButtonMouseDown() {
			if (!this.#params.enabledBySettings) {
				return;
			}
			this.#copilotShown = this.#copilotContextMenu?.isShown();
		}
		#onButtonClick() {
			if (!this.#params.enabledBySettings) {
				BX.UI.InfoHelper.show('limit_copilot_off');
				return;
			}
			if (this.#copilotShown) {
				this.#hide();
			} else {
				this.#show();
			}
		}
		#show() {
			if (this.#copilotLoaded) {
				this.#copilotContextMenu.setContext(this.#params.description);
				this.#copilotContextMenu.show({
					bindElement: this.#getBindElement()
				});
			}
		}
		#getBindElement() {
			return this.#layout.button;
		}
		#hide() {
			this.#copilotContextMenu.hide();
		}
		#copyIntoComment(text) {
			const list = FCList.getInstance({
				ENTITY_XML_ID: this.#params.taskId
			});
			const form = list.form;
			const lhe = LHEPostForm.getHandlerByFormId(list.form.formId);
			if (lhe.oEditor?.IsShown()) {
				lhe.oEditor.action.Exec('insertHTML', text);
			}
			const iframeInitHandler = () => {
				lhe.oEditor.action.Exec('insertHTML', text);
				BX.removeCustomEvent(lhe.oEditor, 'OnAfterIframeInit', iframeInitHandler);
			};
			lhe.exec(() => {
				BX.addCustomEvent(lhe.oEditor, 'OnAfterIframeInit', iframeInitHandler);
			});
			form.show(list);
		}
		#copyIntoNewTask(text) {
			BX.SidePanel.Instance.open(`${this.#params.pathToTaskCreate}#${encodeURIComponent(text)}`);
		}
	}

	exports.TaskCopilotReadonly = TaskCopilotReadonly;

})(this.BX.Tasks.View = this.BX.Tasks.View || {}, BX);
//# sourceMappingURL=script.js.map
