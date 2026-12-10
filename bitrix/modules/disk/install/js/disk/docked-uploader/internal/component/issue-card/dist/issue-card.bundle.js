/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, main_core, main_popup, ui_avatar, ui_system_chip, ui_iconSet_api_core, ui_iconSet_outline, ui_system_typography_vue, ui_system_illustration_vue, disk_dockedUploader_internal_lib_zIndex) {
	'use strict';

	const ART_SIZE = 56;
	const CHIP_AVATAR_CLASS = {
		user: ui_avatar.AvatarRound,
		group: ui_avatar.AvatarHexagon
	};
	const CHIP_AVATAR_SIZE = 14;
	const CHIP_ARROW_SIZE = 14;
	const MAX_CHIP_ROWS = 2;
	const MORE_POPUP_CLOSE_DELAY = 200;
	const CHIP_CLASS = 'disk-docked-uploader-issue-card__chip';
	const HIDDEN_CHIP_CLASS = '--hidden';
	function destroyChipsIn(host) {
		if (!host) {
			return;
		}
		[...host.children].forEach(node => ui_system_chip.Chip.getByNode(node)?.destroy());
		main_core.Dom.clean(host);
	}
	const IssueCard = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderIssueCard',
		components: {
			UiIllustration: ui_system_illustration_vue.Illustration,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			testId: {
				type: String,
				required: true
			},
			nodePrefix: {
				type: String,
				required: true
			},
			illustration: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			text: {
				type: String,
				default: ''
			},
			meta: {
				type: String,
				default: ''
			},
			queueChips: {
				type: Array,
				default: () => []
			},
			metaForReader: {
				type: Boolean,
				default: false
			},
			tone: {
				type: String,
				default: 'alert'
			}
		},
		setup() {
			return {
				ART_SIZE,
				overflow: {
					observer: null,
					observedHost: null,
					width: 0,
					visibleCount: 0,
					more: null,
					popup: null,
					closeTimer: null
				}
			};
		},
		computed: {
			rootClass() {
				return `disk-docked-uploader-issue-card --${this.tone}`;
			}
		},
		watch: {
			queueChips: {
				handler(next, previous) {
					if (next !== previous && JSON.stringify(next) === JSON.stringify(previous)) {
						return;
					}
					this.renderQueueChips();
				},
				deep: true,
				flush: 'post'
			}
		},
		mounted() {
			this.renderQueueChips();
		},
		beforeUnmount() {
			this.overflow.observer?.disconnect();
			this.overflow.observer = null;
			this.overflow.observedHost = null;
			this.destroyQueueChips();
		},
		methods: {
			destroyQueueChips() {
				this.destroyMorePopup();
				this.removeMoreChip();
				destroyChipsIn(this.$refs.chips);
			},
			renderQueueChips() {
				this.destroyQueueChips();
				const host = this.$refs.chips;
				this.observeChips(host ?? null);
				if (!host) {
					return;
				}
				this.queueChips.forEach(item => {
					const node = this.renderChip(item);
					main_core.Dom.addClass(node, CHIP_CLASS);
					this.markChipCaption(node, true);
					main_core.Dom.append(node, host);
				});
				this.layoutQueueChips();
			},
			renderChip(item) {
				const chip = new ui_system_chip.Chip({
					design: ui_system_chip.ChipDesign.ShadowNoAccent,
					size: ui_system_chip.ChipSize.Xs,
					rounded: true
				});
				const node = chip.render();
				chip.setText(item.caption);
				main_core.Dom.attr(node, 'tabindex', null);
				main_core.Dom.style(node, 'cursor', 'default');
				if (item.storageName) {
					main_core.Dom.prepend(this.renderChipAvatar(item), node);
				}
				const text = node.querySelector('.ui-chip-text');
				if (text !== null) {
					this.drawCaptionArrow(text, item);
				}
				return node;
			},
			markChipCaption(node, marked) {
				const text = node.querySelector('.ui-chip-text');
				if (text !== null) {
					main_core.Dom.attr(text, 'data-testid', marked ? this.nodeId('meta') : null);
				}
			},
			setChipHidden(node, hidden) {
				if (hidden) {
					main_core.Dom.addClass(node, HIDDEN_CHIP_CLASS);
				} else {
					main_core.Dom.removeClass(node, HIDDEN_CHIP_CLASS);
				}
				this.markChipCaption(node, !hidden);
			},
			layoutQueueChips() {
				const host = this.$refs.chips;
				this.destroyMorePopup();
				this.removeMoreChip();
				if (!host) {
					return;
				}
				this.overflow.width = host.clientWidth;
				const chips = [...host.children];
				chips.forEach(node => this.setChipHidden(node, false));
				this.overflow.visibleCount = chips.length;
				const rowTops = [];
				const overflowAt = chips.findIndex(node => {
					const top = node.offsetTop;
					if (!rowTops.includes(top)) {
						rowTops.push(top);
					}
					return rowTops.length > MAX_CHIP_ROWS;
				});
				if (overflowAt === -1) {
					return;
				}
				const lastRowTop = rowTops[MAX_CHIP_ROWS - 1];
				let visibleCount = overflowAt;
				chips.slice(visibleCount).forEach(node => this.setChipHidden(node, true));
				const more = this.renderMoreChip(chips.length - visibleCount);
				main_core.Dom.append(more, host);
				while (visibleCount > 0 && more.offsetTop > lastRowTop) {
					visibleCount--;
					this.setChipHidden(chips[visibleCount], true);
					this.overflow.more?.setText(`+${chips.length - visibleCount}`);
				}
				this.overflow.visibleCount = visibleCount;
			},
			renderMoreChip(count) {
				const chip = new ui_system_chip.Chip({
					design: ui_system_chip.ChipDesign.ShadowNoAccent,
					size: ui_system_chip.ChipSize.Xs,
					rounded: true
				});
				const node = chip.render();
				chip.setText(`+${count}`);
				main_core.Dom.attr(node, {
					'data-testid': this.nodeId('chips-more'),
					role: 'button',
					'aria-haspopup': 'true',
					'aria-expanded': 'false'
				});
				main_core.Dom.style(node, 'cursor', 'default');
				main_core.Event.bind(node, 'mouseenter', this.openMorePopup);
				main_core.Event.bind(node, 'focus', this.openMorePopup);
				main_core.Event.bind(node, 'mouseleave', this.scheduleMorePopupClose);
				main_core.Event.bind(node, 'blur', this.handleMoreBlur);
				main_core.Event.bind(node, 'keydown', this.handleMoreKeydown);
				this.overflow.more = chip;
				return node;
			},
			removeMoreChip() {
				const node = this.overflow.more?.getWrapper();
				if (node) {
					main_core.Event.unbindAll(node);
					main_core.Dom.remove(node);
				}
				this.overflow.more?.destroy();
				this.overflow.more = null;
			},
			handleMoreBlur() {
				if (!this.overflow.popup?.getPopupContainer().matches(':hover')) {
					this.closeMorePopup();
				}
			},
			handleMoreKeydown(event) {
				if (event.key === 'Escape' && this.overflow.popup?.isShown()) {
					event.stopPropagation();
					this.closeMorePopup();
				}
			},
			openMorePopup() {
				this.cancelMorePopupClose();
				const bindElement = this.overflow.more?.getWrapper();
				if (!bindElement) {
					return;
				}
				if (!this.overflow.popup) {
					const content = main_core.Dom.create('div', {
						attrs: {
							class: 'disk-docked-uploader-issue-card__popup-chips'
						}
					});
					this.queueChips.slice(this.overflow.visibleCount).forEach(item => {
						main_core.Dom.append(this.renderChip(item), content);
					});
					this.overflow.popup = new main_popup.Popup({
						bindElement,
						content,
						autoHide: false,
						closeByEsc: true,
						focusTrap: false,
						angle: true,
						maxWidth: 320,
						cacheable: true,
						events: {
							onPopupClose: () => {
								const more = this.overflow.more?.getWrapper();
								if (more) {
									main_core.Dom.attr(more, 'aria-expanded', 'false');
								}
							}
						}
					});
					const container = this.overflow.popup.getPopupContainer();
					main_core.Dom.attr(container, {
						'data-testid': this.nodeId('chips-popup'),
						'aria-hidden': 'true'
					});
					main_core.Event.bind(container, 'mouseenter', this.cancelMorePopupClose);
					main_core.Event.bind(container, 'mouseleave', this.scheduleMorePopupClose);
				}
				if (!this.overflow.popup.isShown()) {
					this.overflow.popup.show();
					disk_dockedUploader_internal_lib_zIndex.raiseAboveWidget(this.overflow.popup.getPopupContainer());
				}
				main_core.Dom.attr(bindElement, 'aria-expanded', 'true');
			},
			scheduleMorePopupClose() {
				this.cancelMorePopupClose();
				this.overflow.closeTimer = setTimeout(this.closeMorePopup, MORE_POPUP_CLOSE_DELAY);
			},
			cancelMorePopupClose() {
				if (this.overflow.closeTimer !== null) {
					clearTimeout(this.overflow.closeTimer);
					this.overflow.closeTimer = null;
				}
			},
			closeMorePopup() {
				this.cancelMorePopupClose();
				this.overflow.popup?.close();
			},
			destroyMorePopup() {
				this.cancelMorePopupClose();
				const popup = this.overflow.popup;
				if (!popup) {
					return;
				}
				this.overflow.popup = null;
				const container = popup.getPopupContainer();
				main_core.Event.unbindAll(container);
				destroyChipsIn(popup.getContentContainer()?.firstElementChild);
				popup.destroy();
			},
			observeChips(host) {
				if (this.overflow.observedHost === host) {
					return;
				}
				this.overflow.observer?.disconnect();
				this.overflow.observer = null;
				this.overflow.observedHost = host;
				if (!host || !main_core.Type.isFunction(globalThis.ResizeObserver)) {
					return;
				}
				this.overflow.observer = new ResizeObserver(() => {
					if (host.clientWidth !== this.overflow.width) {
						this.layoutQueueChips();
					}
				});
				this.overflow.observer.observe(host);
			},
			drawCaptionArrow(text, item) {
				if (!item.storagePart || !item.folderPart || !item.separator) {
					return;
				}
				const arrow = main_core.Dom.create('span', {
					attrs: {
						class: 'disk-docked-uploader-issue-card__chip-arrow',
						'aria-hidden': 'true'
					}
				});
				new ui_iconSet_api_core.Icon({
					icon: ui_iconSet_api_core.Outline.ARROW_RIGHT_S,
					size: CHIP_ARROW_SIZE,
					color: 'var(--ui-color-base-4)'
				}).renderTo(arrow);
				const separator = main_core.Dom.create('span', {
					attrs: {
						class: 'disk-docked-uploader-issue-card__chip-separator'
					},
					text: item.separator
				});
				main_core.Dom.clean(text);
				text.append(item.storagePart, arrow, separator, item.folderPart);
			},
			renderChipAvatar(item) {
				const AvatarClass = CHIP_AVATAR_CLASS[item.storageKind ?? ''] ?? ui_avatar.AvatarSquare;
				const options = {
					size: CHIP_AVATAR_SIZE
				};
				if (item.storageImageSrc) {
					options.picPath = item.storageImageSrc;
				} else if (AvatarClass !== ui_avatar.AvatarRound) {
					options.title = item.storageName ?? '';
				}
				const avatar = main_core.Dom.create('span', {
					attrs: {
						class: 'disk-docked-uploader-issue-card__chip-avatar',
						'aria-hidden': 'true'
					}
				});
				new AvatarClass(options).renderTo(avatar);
				return avatar;
			},
			nodeId(suffix) {
				return `${this.nodePrefix}-${suffix}`;
			}
		},
		template: `
		<div :class="rootClass" :data-testid="testId" :style="{ '--disk-docked-uploader-art-size': ART_SIZE + 'px' }">
			<span class="disk-docked-uploader-issue-card__art" :data-testid="nodeId('icon')">
				<UiIllustration :name="illustration" :size="ART_SIZE"/>
			</span>
			<div class="disk-docked-uploader-issue-card__body">
				<span class="disk-docked-uploader-issue-card__title" :data-testid="nodeId('title')">
					<HeadlineXs>{{ title }}</HeadlineXs>
				</span>
				<span v-if="text" class="disk-docked-uploader-issue-card__text">
					<span :data-testid="nodeId('text')">
						<TextSm className="disk-docked-uploader-text --secondary">{{ text }}</TextSm>
					</span>
					<template v-if="$slots.textAfter">{{ ' ' }}<slot name="textAfter"/></template>
				</span>
				<slot name="extra"/>
				<div
					v-if="queueChips.length > 0"
					ref="chips"
					class="disk-docked-uploader-issue-card__chips"
				/>
				<span
					v-else-if="meta"
					class="disk-docked-uploader-issue-card__text"
					:class="{ 'disk-docked-uploader-issue-card__for-reader': metaForReader }"
					:data-testid="nodeId('meta')"
				>
					<TextXs className="disk-docked-uploader-text --muted">{{ meta }}</TextXs>
				</span>
				<div v-if="$slots.actions" class="disk-docked-uploader-issue-card__actions">
					<slot name="actions"/>
				</div>
			</div>
		</div>
	`
	});

	exports.IssueCard = IssueCard;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX, BX.Main, BX.UI, BX.UI.System.Chip, BX.UI.IconSet, window, BX.UI.System.Typography.Vue, BX.UI.System.Illustration.Vue, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=issue-card.bundle.js.map
