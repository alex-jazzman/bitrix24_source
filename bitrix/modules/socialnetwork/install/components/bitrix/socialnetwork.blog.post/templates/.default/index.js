/* eslint-disable */
this.BX = this.BX || {};
this.BX.Socialnetwork = this.BX.Socialnetwork || {};
this.BX.Socialnetwork.Blog = this.BX.Socialnetwork.Blog || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	class BlogCopilotReadonly {
		#params;
		#layout;
		#copilotLoaded;
		#copilotContextMenu;
		#copilotShown;
		#adjustAnimation;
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
			<span class="feed-inform-item feed-inform-comments feed-copilot-readonly">
				<a>${this.#params.copilotName}</a>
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
					text: main_core.Loc.getMessage('BLOG_POST_BUTTON_COPILOT_COPY_INTO_COMMENT'),
					command: () => {
						const resultText = this.#copilotContextMenu.getResultText();
						this.#copilotContextMenu.hide();
						this.#copyIntoComment(resultText);
					}
				}, {
					code: 'insert-into-new-post',
					text: main_core.Loc.getMessage('BLOG_POST_BUTTON_COPILOT_COPY_INTO_NEW_POST'),
					command: () => {
						const resultText = this.#copilotContextMenu.getResultText();
						this.#copilotContextMenu.hide();
						this.#copyIntoNewPost(resultText);
					}
				}]
			};
			this.#copilotContextMenu = new CopilotContextMenu(options);
			this.#bindEvents();
			try {
				await this.#copilotContextMenu.init();
				this.#copilotLoaded = true;
			} catch (e) {
				console.error('Failed to init copilot', e);
			}
		}
		#bindEvents() {
			main_core_events.EventEmitter.subscribe('onPullEvent-unicomments', this.#startAdjustAnimation.bind(this));
		}
		#startAdjustAnimation() {
			this.#adjustAnimation?.stop();
			// eslint-disable-next-line new-cap
			this.#adjustAnimation = new BX.easing({
				duration: 1000,
				start: {},
				finish: {},
				transition: BX.easing.makeEaseOut(BX.easing.transitions.linear),
				step: () => {
					if (this.#copilotContextMenu.isShown()) {
						this.#copilotContextMenu.adjustPosition();
					}
				},
				complete: () => {
					this.#adjustAnimation = null;
				}
			});
			this.#adjustAnimation.animate();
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
				this.#copilotContextMenu.setContext(this.#params.blogText);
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
				ENTITY_XML_ID: this.#params.blogId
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
		#copyIntoNewPost(text) {
			const pathToPostCreate = main_core.Uri.addParam(this.#params.pathToPostCreate, {
				getTextFromHash: 'Y'
			});
			location.href = `${pathToPostCreate}#${encodeURIComponent(text)}`;
		}
	}

	exports.BlogCopilotReadonly = BlogCopilotReadonly;

})(this.BX.Socialnetwork.Blog.Post = this.BX.Socialnetwork.Blog.Post || {}, BX, BX.Event);
//# sourceMappingURL=index.js.map
