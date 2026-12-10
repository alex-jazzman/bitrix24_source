/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_iconSet_outline, ui_designTokens_air, ui_system_typography, ui_buttons) {
	'use strict';

	const COLLAPSE_DURATION = 300;
	let contentCounter = 0;
	class DashboardRelatedEntitiesList {
		#entities;
		#onOpen;
		constructor(entities, options = {}) {
			this.#entities = entities;
			this.#onOpen = options.onOpen || null;
		}
		render() {
			const items = [];
			for (let i = 0; i < this.#entities.length; i++) {
				items.push(this.#getItemNode(this.#entities[i], i === this.#entities.length - 1));
			}
			const container = main_core.Tag.render`
			<div class="superset-dashboard-related-entities-list">
				${items}
			</div>
		`;
			this.#addEventListeners(container);
			return container;
		}
		#openEntity(url, onDone = null) {
			if (this.#onOpen) {
				this.#onOpen(url, onDone);
				return;
			}
			window.open(url, '_blank');
			if (onDone) {
				onDone();
			}
		}
		#addEventListeners(container) {
			const headers = container.querySelectorAll('.superset-dashboard-related-entities-list-item__header');
			headers.forEach(header => {
				main_core.Event.bind(header, 'click', event => {
					const item = header.closest('.superset-dashboard-related-entities-list-item');
					if (item) {
						const wasExpanded = item.classList.contains('--expanded');
						const content = item.querySelector('.superset-dashboard-related-entities-list-item__content');
						const toggle = item.querySelector('.superset-dashboard-related-entities-list-item__toggle');
						if (!wasExpanded) {
							content.hidden = false;
							content.inert = false;
							// Reading the layout applies the collapsed state, so the opening is animated from it.
							void content.offsetHeight;
							main_core.Dom.addClass(item, '--expanded');
							toggle.setAttribute('aria-expanded', 'true');
							content.style.maxHeight = content.scrollHeight + 'px';
							this.#scrollToItem(item, container);
						} else {
							main_core.Dom.removeClass(item, '--expanded');
							toggle.setAttribute('aria-expanded', 'false');
							content.style.maxHeight = '0';
							// The links leave the Tab order at once, the section is hidden when it has collapsed.
							content.inert = true;
							this.#hideWhenCollapsed(item, content);
						}
					}
				});
			});
			const entityLinks = container.querySelectorAll('[data-entity-url]');
			entityLinks.forEach(link => {
				main_core.Event.bind(link, 'click', event => {
					event.preventDefault();
					event.stopPropagation();
					this.#openEntity(link.dataset.entityUrl);
				});
			});
		}
		#hideWhenCollapsed(item, content) {
			let timer = null;
			const hide = event => {
				if (event && event.target !== content) {
					return;
				}
				clearTimeout(timer);
				main_core.Event.unbind(content, 'transitionend', hide);
				if (!main_core.Dom.hasClass(item, '--expanded')) {
					main_core.Dom.attr(content, 'hidden', true);
				}
			};
			main_core.Event.bind(content, 'transitionend', hide);
			timer = setTimeout(() => hide(), COLLAPSE_DURATION);
		}
		#scrollToItem(item, container) {
			const isLastItem = item.classList.contains('superset-dashboard-related-entities-list-item') && item === container.querySelector('.superset-dashboard-related-entities-list-item:last-child');
			if (!isLastItem || this.#entities.length <= 1) {
				return;
			}
			setTimeout(() => {
				const itemRect = item.getBoundingClientRect();
				const containerRect = container.getBoundingClientRect();

				// if element is hide by bottom edge of list - scroll to element after open
				if (itemRect.bottom > containerRect.bottom) {
					const scrollTop = container.scrollTop + (itemRect.bottom - containerRect.bottom) + 20; // +20px for padding
					container.scrollTo({
						top: scrollTop,
						behavior: 'smooth'
					});
				}
			}, 200);
		}
		#getTypeName(type) {
			switch (type) {
				case 'dashboard':
					return main_core.Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_TYPE_DASHBOARD');
				case 'chart':
					return main_core.Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_TYPE_CHART');
				default:
					return '';
			}
		}
		#getItemNode(item, lastItem) {
			contentCounter++;
			const contentId = `superset-dashboard-related-entities-list-content-${contentCounter}`;
			const toggleLabel = main_core.Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_TOGGLE_ARIA', {
				'#TITLE#': item.title
			});
			return main_core.Tag.render`
			<div class="superset-dashboard-related-entities-list-item">
				<div class="--ui-hoverable superset-dashboard-related-entities-list-item__header">
					<div class="superset-dashboard-related-entities-list-item__info">
						<div class="superset-dashboard-related-entities-list-item__title-wrapper">
							<a class="superset-dashboard-related-entities-list-item__title" href="#" data-entity-url="${item.link}">
								${ui_system_typography.Text.render(item.title, {
			size: 'md',
			className: '--ui-hoverable'
		})}
							</a>
						</div>
						${ui_system_typography.Text.render(this.#getTypeName(item.type), {
			tag: 'div',
			size: '2xs',
			className: 'superset-dashboard-related-entities-list-item__type'
		})}
					</div>
					<button
						type="button"
						class="superset-dashboard-related-entities-list-item__toggle"
						aria-expanded="false"
						aria-controls="${contentId}"
						aria-label="${main_core.Text.encode(toggleLabel)}"
					>
						<span
							class="superset-dashboard-related-entities-list-item__chevron ui-icon-set --chevron-down-l"
							aria-hidden="true"
						></span>
					</button>
				</div>
				${lastItem ? '' : '<div class="superset-dashboard-related-entities-list-item__divider-header"></div>'}
				<div
					id="${contentId}"
					hidden
					class="
						superset-dashboard-related-entities-list-item__content
						${lastItem ? 'superset-dashboard-related-entities-list-item__content_last' : ''}
					"
				>
					${lastItem ? '<div class="superset-dashboard-related-entities-list-item__divider-header superset-dashboard-related-entities-list-item__divider-last-item"></div>' : ''}
					${item.entities.map(subItem => this.#getSubItemNode(subItem))}
				</div>
			</div>
		`;
		}
		#getSubItemNode(item) {
			const openLabel = main_core.Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_OPEN_ARIA', {
				'#TITLE#': item.title
			});
			const button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BI_DASHBOARD_RELATED_ITEMS_LIST_OPEN_BTN'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				onclick: () => {
					if (button.isWaiting()) {
						return;
					}

					// Not setWaiting(): its native disabled would drop the focus from the button to the page.
					button.setState(ui_buttons.ButtonState.WAITING);
					main_core.Dom.attr(buttonNode, 'aria-disabled', 'true');
					this.#openEntity(item.link, () => {
						button.setState(null);
						main_core.Dom.attr(buttonNode, 'aria-disabled', null);
					});
				}
			});
			const buttonNode = button.render();
			buttonNode.setAttribute('aria-label', openLabel);
			return main_core.Tag.render`
			<div class="superset-dashboard-related-entities-list-sub-item">
				<a
					class="superset-dashboard-related-entities-list-sub-item__icon"
					href="#"
					data-entity-url="${item.link}"
					aria-label="${main_core.Text.encode(openLabel)}"
				>
					${this.#getSubItemIconByType(item.type)}
				</a>
				<a class="superset-dashboard-related-entities-list-sub-item__title" href="#" data-entity-url="${item.link}">
					${ui_system_typography.Text.render(item.title, {
			size: 'sm',
			className: '--ui-hoverable'
		})}
				</a>
				<div class="superset-dashboard-related-entities-list-sub-item__button">
					${buttonNode}
				</div>
			</div>
		`;
		}
		#getSubItemIconByType(type) {
			switch (type) {
				case 'chart':
					return main_core.Tag.render`
					<span
						class="ui-icon-set --statistics-arrow superset-dashboard-related-entities-list-item__icon"
						aria-hidden="true"
					></span>
				`;
				case 'dataset':
					return main_core.Tag.render`
					<span
						class="ui-icon-set --o-database superset-dashboard-related-entities-list-item__icon"
						aria-hidden="true"
					></span>
				`;
			}
			return null;
		}
	}

	exports.DashboardRelatedEntitiesList = DashboardRelatedEntitiesList;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, window, window, BX.UI.System.Typography, BX.UI);
