/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
(function (exports, main_core, main_loader) {
	'use strict';

	const ratio = 0.25;
	class Preview {
		#placeholder;
		#page;
		#pageNumber;
		#scale;
		#controls;
		#blocksContainer;
		#blocks;
		#urls;
		#loader;
		#content;
		#options;
		constructor(options = {}) {
			this.#options = options;
			this.#placeholder = main_core.Tag.render`
			<div class="sign-preview__placeholder">
				<p class="sign-preview__placeholder_text">
					${main_core.Loc.getMessage('SIGN_PREVIEW_PLACEHOLDER_TEXT')}
				</p>
				<img
					src="/bitrix/js/sign/v2/preview/src/images/placeholder.png"
					class="sign-preview__placeholder__img"
				/>
			</div>`;
			this.#page = main_core.Tag.render`<img class="sign-preview__page" />`;
			this.#blocksContainer = main_core.Tag.render`<div class="sign-preview__blocks"></div>`;
			this.#content = main_core.Tag.render`
			<div class="sign-preview__content">
				<div class="sign-preview__content_scalable">
					${this.#placeholder}
					${this.#page}
					${this.#blocksContainer}
				</div>
			</div>`;
			this.#blocks = new Map();
			this.#controls = this.#createControls();
			this.#urls = [];
			this.#pageNumber = 0;
			this.#scale = 1;
			this.#loader = new main_loader.Loader({
				target: this.#content,
				size: 80
			});
		}
		#createBlockStyles(block) {
			const {
				style,
				position,
				type
			} = block;
			const {
				width,
				height,
				widthPx,
				heightPx
			} = position;
			const inlineStyles = {
				...style,
				top: `${position.top}%`,
				left: `${position.left}%`,
				width: `${width}%`,
				height: `${height}%`
			};
			if (type === 'image') {
				return inlineStyles;
			}
			const {
				width: pageWidth,
				height: pageHeight
			} = this.#page.getBoundingClientRect();
			const widthRatio = widthPx / (width / 100 * (pageWidth > 0 ? pageWidth : 446));
			const heightRatio = heightPx / (height / 100 * (pageHeight > 0 ? pageHeight : 630));
			const fontSize = (parseFloat(style.fontSize) || 14) / widthRatio;
			const padding = `${5 / heightRatio}px ${8 / widthRatio}px`;
			Object.assign(inlineStyles, {
				padding,
				fontSize: `${fontSize}px`
			});
			return inlineStyles;
		}
		async #createBlocks(blocksData) {
			const isLoaded = this.#page.complete && this.#page.naturalHeight !== 0;
			if (!isLoaded) {
				await new Promise(resolve => main_core.Event.bindOnce(this.#page, 'load', resolve));
			}
			main_core.Dom.clean(this.#blocksContainer);
			const {
				blocksTemplate,
				blocks
			} = blocksData.reduce((acc, block) => {
				const node = main_core.Tag.render`
				<div class="sign-preview__block"></div>
			`;
				const blockContent = this.#getBlockContent(block);
				if (blockContent) {
					main_core.Dom.append(blockContent, node);
					main_core.Dom.addClass(node, '--filled');
				}
				const inlineStyles = this.#createBlockStyles(block);
				Object.keys(inlineStyles).forEach(styleName => {
					node.style[styleName] = inlineStyles[styleName];
				});
				const {
					blocks,
					blocksTemplate
				} = acc;
				const {
					page
				} = block.position;
				blocks.set(page, [...(blocks.get(page) ?? []), node]);
				main_core.Dom.append(node, blocksTemplate);
				return acc;
			}, {
				blocks: new Map(),
				blocksTemplate: new DocumentFragment()
			});
			main_core.Dom.append(blocksTemplate, this.#blocksContainer);
			return blocks;
		}
		#getBlockContent(block) {
			if (block.type === 'image') {
				return this.#getImageLayout(block);
			}
			return this.#getTextLayout(block);
		}
		#getImageLayout(block) {
			const url = block.data.__view?.base64;
			if (!url) {
				return null;
			}
			return main_core.Tag.render`<img src="data:image;base64,${url}" />`;
		}
		#getTextLayout(block) {
			let text = block.data.text;
			if (!text) {
				return null;
			}
			text = main_core.Text.encode(text);
			const span = main_core.Tag.render`<span>${text}</span>`;
			span.innerHTML = text.replaceAll('[br]', '<br />');
			return span;
		}
		#createControls() {
			const pagination = main_core.Tag.render`
			<div class="sign-preview__pagination">
				<button
					type="button"
					class="sign-preview__btn sign-preview__pagination_btn --prev"
					aria-label="${main_core.Loc.getMessage('SIGN_PREVIEW_PAGE_PREV')}"
					title="${main_core.Loc.getMessage('SIGN_PREVIEW_PAGE_PREV')}"
					onclick="${() => {
			if (this.#pageNumber === 0) {
				return;
			}
			this.#pageNumber -= 1;
			this.#render();
		}}"
				>
				</button>
				<span class="sign-preview__pagination_page-num" aria-live="polite"></span>
				<button
					type="button"
					class="sign-preview__btn sign-preview__pagination_btn --next"
					aria-label="${main_core.Loc.getMessage('SIGN_PREVIEW_PAGE_NEXT')}"
					title="${main_core.Loc.getMessage('SIGN_PREVIEW_PAGE_NEXT')}"
					onclick="${() => {
			if (this.#pageNumber >= this.#urls.length - 1) {
				return;
			}
			this.#pageNumber += 1;
			this.#render();
		}}"
				>
				</button>
			</div>
		`;
			const zoom = main_core.Tag.render`
			<div class="sign-preview__zoom">
				<button
					type="button"
					class="sign-preview__btn sign-preview__zoom_btn --plus"
					aria-label="${main_core.Loc.getMessage('SIGN_PREVIEW_ZOOM_OUT')}"
					title="${main_core.Loc.getMessage('SIGN_PREVIEW_ZOOM_OUT')}"
					onclick="${() => {
			if (this.#scale <= 1) {
				return;
			}
			this.#scale -= ratio;
			this.#renderContent();
			this.#renderZoom();
		}}"
				>
				</button>
				<span class="sign-preview__zoom_value">100%</span>
				<button
					type="button"
					class="sign-preview__btn sign-preview__zoom_btn --minus"
					aria-label="${main_core.Loc.getMessage('SIGN_PREVIEW_ZOOM_IN')}"
					title="${main_core.Loc.getMessage('SIGN_PREVIEW_ZOOM_IN')}"
					onclick="${() => {
			if (this.#scale >= 2) {
				return;
			}
			this.#scale += ratio;
			this.#renderContent();
			this.#renderZoom();
		}}"
				></button>
			</div>
		`;
			return main_core.Tag.render`
			<div class="sign-preview__controls">
				${pagination}
				${zoom}
			</div>
		`;
		}
		getLayout() {
			const layout = main_core.Tag.render`
			<div class="sign-preview">
				${this.#content}
				${this.#controls}
				${this.#options?.layout?.getAfterPreviewLayoutCallback?.() ?? ''}
			</div>
		`;
			this.#render();
			return layout;
		}
		#render() {
			this.#renderContent();
			this.#renderBlocks();
			this.#renderControls();
		}
		#renderContent() {
			main_core.Dom.removeClass(this.#placeholder, '--hidden');
			main_core.Dom.removeClass(this.#page, '--hidden');
			const {
				parentElement: scalable
			} = this.#page;
			if (this.#urls.length === 0) {
				main_core.Dom.addClass(this.#page, '--hidden');
				this.#page.src = '';
				scalable.style.transform = '';
				return;
			}
			main_core.Dom.addClass(this.#placeholder, '--hidden');
			const url = this.#urls[this.#pageNumber];
			this.#page.src = url;
			scalable.style.transform = `scale(${this.#scale})`;
		}
		#renderBlocks() {
			const visibleBlocks = this.#blocks.get(this.#pageNumber + 1) ?? [];
			const allBlocks = [...this.#blocks.values()].flat();
			allBlocks.forEach(block => {
				if (visibleBlocks.includes(block)) {
					main_core.Dom.removeClass(block, '--hidden');
					return;
				}
				main_core.Dom.addClass(block, '--hidden');
			});
		}
		#renderControls() {
			if (this.#urls.length === 0) {
				main_core.Dom.addClass(this.#controls, '--locked');
				this.#pageNumber = 0;
				this.#scale = 1;
				return;
			}
			main_core.Dom.removeClass(this.#controls, '--locked');
			this.#renderPagination();
			this.#renderZoom();
		}
		#renderPagination() {
			const [pagination] = this.#controls.children;
			const [prevBtn, content, nextBtn] = pagination.children;
			const message = main_core.Loc.getMessage('SIGN_PREVIEW_PAGE');
			const totalPages = this.#urls.length;
			const isFirstPage = this.#pageNumber === 0;
			const isLastPage = this.#pageNumber === totalPages - 1;
			prevBtn.disabled = isFirstPage;
			nextBtn.disabled = isLastPage;
			main_core.Dom.toggleClass(prevBtn, '--disabled', isFirstPage);
			main_core.Dom.toggleClass(nextBtn, '--disabled', isLastPage);
			content.textContent = `${message} ${this.#pageNumber + 1}/${totalPages}`;
		}
		#renderZoom() {
			const [, zoom] = this.#controls.children;
			const [zoomOutBtn, content, zoomInBtn] = zoom.children;
			content.textContent = `${this.#scale * 100}%`;
			const overflowed = this.#page.parentElement.parentElement;
			const canZoomOut = this.#scale > 1;
			const canZoomIn = this.#scale < 2;
			zoomOutBtn.disabled = !canZoomOut;
			zoomInBtn.disabled = !canZoomIn;
			main_core.Dom.toggleClass(zoomOutBtn, '--disabled', !canZoomOut);
			main_core.Dom.toggleClass(zoomInBtn, '--disabled', !canZoomIn);
			main_core.Dom.toggleClass(overflowed, '--overflowed', canZoomOut);
		}
		set urls(urls) {
			this.#urls = urls.length ? [...this.#urls, ...urls] : [];
			this.#renderContent();
			this.#renderControls();
		}
		hasUrls() {
			return main_core.Type.isArrayFilled(this.#urls);
		}
		set ready(isReady) {
			if (isReady) {
				this.#loader.hide();
				main_core.Dom.removeClass(this.#content, '--with-overlay');
				return;
			}
			main_core.Dom.addClass(this.#content, '--with-overlay');
			this.#loader.show();
		}
		async setBlocks(blocks = []) {
			main_core.Dom.clean(this.#blocksContainer);
			if (!blocks?.length) {
				return;
			}
			this.#blocks = await this.#createBlocks(blocks);
			this.#renderBlocks();
		}
	}

	exports.Preview = Preview;

})(this.BX.Sign.V2 = this.BX.Sign.V2 || {}, BX, BX);
//# sourceMappingURL=preview.bundle.js.map
