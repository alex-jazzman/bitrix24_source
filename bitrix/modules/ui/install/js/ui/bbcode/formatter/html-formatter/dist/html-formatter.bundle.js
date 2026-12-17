/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.BBCode = this.BX.UI.BBCode || {};
(function (exports, main_core, ui_bbcode_formatter, ui_bbcode_model, ui_smiley, ui_codeParser, ui_bbcode_parser, ui_videoService) {
	'use strict';

	function createEmptyParagraphs(scheme, count = 1) {
		const result = [];
		for (let i = 0; i < count; i++) {
			result.push(scheme.createElement({
				name: 'p'
			}));
		}
		return result;
	}

	function shouldWrapInParagraph(node) {
		return node.getType() !== ui_bbcode_model.BBCodeNode.ELEMENT_NODE || node.hasGroup('#inline') || node.hasGroup('#inlineBlock');
	}

	function wrapTextNodes(nodes, scheme) {
		const result = [];
		let currentParagraph = null;
		let lineBreaks = 0;
		const dropsTabs = paragraphDropsTabs(scheme);
		for (const node of nodes) {
			if (scheme.isNewLine(node)) {
				lineBreaks++;
				continue;
			}
			if (shouldWrapInParagraph(node)) {
				if (currentParagraph === null || lineBreaks >= 2) {
					result.push(...createEmptyParagraphs(scheme, lineBreaks - 2));
					currentParagraph = scheme.createElement({
						name: 'p'
					});
					result.push(currentParagraph);
				} else if (lineBreaks === 1) {
					currentParagraph.appendChild(scheme.createNewLine());
				}

				// A paragraph that takes no tab drops it once it is in the tree. Handed over one by one, the tabs
				// are copied into its list of refused children anew each time: a square of their number
				if (!dropsTabs || !scheme.isTab(node)) {
					currentParagraph.appendChild(node);
				}
			} else {
				if (lineBreaks > 2) {
					result.push(...createEmptyParagraphs(scheme, lineBreaks - 2));
				}
				result.push(node);
				currentParagraph = null;
			}
			lineBreaks = 0;
		}

		// to avoid a height collapsing for empty elements
		if (result.length === 0) {
			return [scheme.createElement({
				name: 'p'
			})];
		}
		return result;
	}

	// The paragraph drops a tab on its own when it neither takes it, nor converts its children, nor decides on refused ones
	function paragraphDropsTabs(scheme) {
		const paragraph = scheme.getTagScheme('p');
		return Boolean(paragraph) && !scheme.isChildAllowed('p', '#tab') && !main_core.Type.isFunction(paragraph.getChildConverter()) && !paragraph.hasNotAllowedChildrenCallback();
	}

	function normalizeTextNodes(node) {
		const scheme = node.getScheme();
		const children = node.getChildren();
		let wrapped = children;
		// The children leave the node in one go: taken into a paragraph one by one, each of them walks
		// the whole child list of the node to leave it, and the time grows as a square of their number
		node.setChildren([]);
		try {
			wrapped = wrapTextNodes(children, scheme);
		} finally {
			// a failure gives the node back the children it had
			node.setChildren(wrapped);
		}
		return node;
	}

	class RootNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: '#root',
				convert() {
					return document.createDocumentFragment();
				},
				before({
					node
				}) {
					return normalizeTextNodes(node);
				},
				after({
					element,
					formatter
				}) {
					const mode = formatter.getContainerMode();
					if (mode === 'void' || mode === 'collapsed') {
						const container = main_core.Tag.render`<div class="ui-typography-container --${mode}"></div>`;
						main_core.Dom.append(element, container);
						return container;
					}
					return element;
				},
				...options
			});
		}
	}

	function findParent(startingNode, findFn) {
		let curr = startingNode;
		while (curr !== null && curr.getType() !== ui_bbcode_model.BBCodeNode.ROOT_NODE) {
			if (findFn(curr)) {
				return curr;
			}
			curr = curr.getParent();
		}
		return null;
	}

	class TextNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		#smileyParser = null;
		constructor(options = {}) {
			super({
				name: '#text',
				convert({
					node
				}) {
					const text = node.toString({
						encode: false
					});
					// code, inline or not, shows its text as it is
					if (findParent(node, parent => ['code', 'icode'].includes(parent.getName()))) {
						return document.createTextNode(text);
					}
					const splits = this.#smileyParser.parse(text);
					if (splits.length === 0) {
						return document.createTextNode(text);
					}

					// console.log('splits', splits);

					const fragment = document.createDocumentFragment();
					let currentIndex = 0;
					for (const split of splits) {
						if (currentIndex < split.start) {
							const chunk = document.createTextNode(text.slice(currentIndex, split.start));
							main_core.Dom.append(chunk, fragment);
						}
						const typing = text.slice(split.start, split.end);
						const smiley = ui_smiley.SmileyManager.get(typing);
						if (smiley === null) {
							main_core.Dom.append(document.createTextNode(typing), fragment);
						} else {
							main_core.Dom.append(this.createImg(smiley), fragment);
						}
						currentIndex = split.end;
					}
					if (currentIndex < text.length) {
						const tail = document.createTextNode(text.slice(currentIndex));
						main_core.Dom.append(tail, fragment);
					}
					return fragment;
				},
				...options
			});
			this.#smileyParser = new ui_smiley.SmileyParser(ui_smiley.SmileyManager.getAll());
		}
		createImg(smiley) {
			const img = document.createElement('img');
			img.src = encodeURI(smiley.getImage());
			img.className = 'ui-typography-smiley';
			img.alt = smiley.getTyping();
			if (smiley.getWidth() > 0 && smiley.getHeight() > 0) {
				main_core.Dom.style(img, {
					width: `${smiley.getWidth()}px`,
					height: `${smiley.getHeight()}px`
				});
			}
			return img;
		}
	}

	class TabNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: '#tab',
				convert({
					node
				}) {
					if (node.getParent().getName() === 'code') {
						return document.createTextNode(node.toString());
					}
					return document.createTextNode(' ');
				},
				...options
			});
		}
	}

	class LinebreakNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: '#linebreak',
				convert({
					node
				}) {
					return document.createElement('br');
				},
				...options
			});
		}
	}

	class HrNodeFormatter extends ui_bbcode_formatter.NodeFormatter
	{
		constructor(options = {})
		{
			super({
				name: 'hr',
				convert() {
					return main_core.Tag.render`<hr class="ui-typography-hr">`;
				},
				...options,
			});
		}
	}

	function normalizeLineBreaks(node) {
		const scheme = node.getScheme();

		// To avoid a height collapsing for empty elements we need to add an additional <br> (<p></p> => <p><br></p>).
		// If we end an element with a LineBreakNode, then we need to add an additional <br>.
		// A browser doesn't render the last <br> (<p>text<br></p>).

		node.appendChild(scheme.createNewLine());
		return node;
	}

	class ParagraphNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'p',
				convert({
					node
				}) {
					return main_core.Dom.create({
						tag: node.getName(),
						attrs: {
							className: 'ui-typography-paragraph'
						}
					});
				},
				before({
					node
				}) {
					return normalizeLineBreaks(node);
				},
				...options
			});
		}
	}

	/* eslint-disable max-classes-per-file -- the formatter registry is keyed by a single name, one class per level */
	class HeadingNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				convert({
					node
				}) {
					return main_core.Dom.create({
						tag: node.getName(),
						attrs: {
							className: `ui-typography-heading-${node.getName()}`
						}
					});
				},
				before({
					node
				}) {
					return normalizeLineBreaks(node);
				},
				...options
			});
		}
	}
	class Heading1NodeFormatter extends HeadingNodeFormatter {
		constructor(options = {}) {
			super({
				name: 'h1',
				...options
			});
		}
	}
	class Heading2NodeFormatter extends HeadingNodeFormatter {
		constructor(options = {}) {
			super({
				name: 'h2',
				...options
			});
		}
	}
	class Heading3NodeFormatter extends HeadingNodeFormatter {
		constructor(options = {}) {
			super({
				name: 'h3',
				...options
			});
		}
	}
	class Heading4NodeFormatter extends HeadingNodeFormatter {
		constructor(options = {}) {
			super({
				name: 'h4',
				...options
			});
		}
	}
	class Heading5NodeFormatter extends HeadingNodeFormatter {
		constructor(options = {}) {
			super({
				name: 'h5',
				...options
			});
		}
	}
	class Heading6NodeFormatter extends HeadingNodeFormatter {
		constructor(options = {}) {
			super({
				name: 'h6',
				...options
			});
		}
	}

	class BoldNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'b',
				convert({
					node
				}) {
					return main_core.Dom.create({
						tag: 'b',
						attrs: {
							className: 'ui-typography-text-bold'
						}
					});
				},
				...options
			});
		}
	}

	class UnderlineNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'u',
				convert({
					node
				}) {
					return main_core.Dom.create({
						tag: 'u',
						attrs: {
							className: 'ui-typography-text-underline'
						}
					});
				},
				...options
			});
		}
	}

	class ItalicNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'i',
				convert({
					node
				}) {
					return main_core.Dom.create({
						tag: 'i',
						attrs: {
							className: 'ui-typography-text-italic'
						}
					});
				},
				...options
			});
		}
	}

	class StrikethroughNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 's',
				convert({
					node
				}) {
					return main_core.Dom.create({
						tag: 's',
						attrs: {
							className: 'ui-typography-text-strikethrough'
						}
					});
				},
				...options
			});
		}
	}

	class TableNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'table',
				convert() {
					return main_core.Dom.create({
						tag: 'table',
						attrs: {
							classname: 'ui-typography-table'
						}
					});
				},
				after({
					element
				}) {
					const container = main_core.Tag.render`<div class="ui-typography-table-scroll"></div>`;
					main_core.Dom.append(element, container);
					return container;
				},
				...options
			});
		}
	}

	class TableHeadCellNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'th',
				convert() {
					return main_core.Dom.create({
						tag: 'th',
						attrs: {
							classname: 'ui-typography-table-cell ui-typography-table-cell-header'
						}
					});
				},
				before({
					node
				}) {
					return normalizeTextNodes(node);
				},
				...options
			});
		}
	}

	class TableDataCellNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'td',
				convert() {
					return main_core.Dom.create({
						tag: 'td',
						attrs: {
							classname: 'ui-typography-table-cell'
						}
					});
				},
				before({
					node
				}) {
					return normalizeTextNodes(node);
				},
				...options
			});
		}
	}

	class TableRowNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'tr',
				convert() {
					return main_core.Dom.create({
						tag: 'tr',
						attrs: {
							classname: 'ui-typography-table-row'
						}
					});
				},
				...options
			});
		}
	}

	class ListNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options) {
			super({
				name: 'list',
				convert({
					node
				}) {
					const tagName = node.getValue() === '1' ? 'ol' : 'ul';
					return main_core.Dom.create({
						tag: tagName,
						attrs: {
							className: `ui-typography-${tagName}`
						}
					});
				},
				...options
			});
		}
	}

	function isListOrBlank(node) {
		const name = node.getName();
		return name === 'list' || name === '#linebreak' || name === '#text' && node.getContent().trim() === '';
	}
	class ListItemNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options) {
			super({
				name: '*',
				convert({
					node,
					formatter
				}) {
					// BBCode nests a list by an item of its own, which needs no marker; an item with its own content,
					// as Markdown nests a list, keeps it
					const children = node.getChildren();
					const nested = formatter.isMarkingEveryListItem?.() !== true && children.some(child => child.getName() === 'list') && children.every(child => isListOrBlank(child));
					return main_core.Dom.create({
						tag: 'li',
						attrs: {
							className: `ui-typography-li${nested ? ' --nested' : ''}`
						}
					});
				},
				...options
			});
		}
	}

	class QuoteNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'quote',
				convert() {
					return main_core.Dom.create({
						tag: 'blockquote',
						attrs: {
							className: 'ui-typography-quote'
						}
					});
				},
				before({
					node
				}) {
					return normalizeTextNodes(node);
				},
				...options
			});
		}
	}

	class CodeNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		#codeParser = new ui_codeParser.CodeParser();
		#highlightFilter = null;
		constructor(options = {}) {
			super({
				name: 'code',
				before({
					node
				}) {
					return node.clone({
						deep: true
					});
				},
				convert({
					node
				}) {
					const content = node.getTextContent();
					// Keep the final empty line visible without adding it to the copied text.
					const layoutLineBreak = document.createElement('br');
					const code = main_core.Dom.create({
						tag: 'code',
						attrs: {
							className: 'ui-typography-code'
						},
						dataset: {
							decorator: true
						},
						children: [...this.#getContentNodes(content), layoutLineBreak]
					});
					const button = main_core.Tag.render`
					<button type="button"
						class="ui-typography-code-copy-button"
						onclick="${this.#handleCopyButtonClick.bind(this, code, layoutLineBreak)}"
						title="${main_core.Loc.getMessage('HTML_FORMATTER_COPY_TO_CLIPBOARD')}"
						aria-label="${main_core.Loc.getMessage('HTML_FORMATTER_COPY_TO_CLIPBOARD')}"
					>
						<span class="ui-typography-code-copy-icon ui-icon-set --o-copy"></span>
						<span class="ui-typography-code-copy-icon ui-icon-set --o-copied"></span>
					</button>
				`;
					const buttonOverlay = main_core.Dom.create({
						tag: 'div',
						attrs: {
							className: 'ui-typography-code-copy-button-overlay'
						},
						children: [button]
					});
					return main_core.Dom.create({
						tag: 'div',
						attrs: {
							className: 'ui-typography-code-container'
						},
						events: {
							mouseenter: () => {
								main_core.Dom.removeClass(button, ['--copied']);
								main_core.Dom.addClass(button, '--visible');
							},
							mouseleave: () => {
								main_core.Dom.removeClass(button, ['--visible']);
							}
						},
						dataset: {
							decorator: true
						},
						children: [code, buttonOverlay]
					});
				},
				...options
			});
		}

		/**
		 * Decides for every code block whether it is highlighted. A refused block is written as its text:
		 * no parsing and no element per token. null highlights every block.
		 */
		setHighlightFilter(filter) {
			this.#highlightFilter = main_core.Type.isFunction(filter) ? filter : null;
		}
		#getContentNodes(content) {
			if (this.#highlightFilter === null || this.#highlightFilter(content) === true) {
				return getCodeTokenNodes(this.#codeParser.parse(content));
			}

			// The code element keeps line breaks of its text (white-space: pre-wrap)
			return [document.createTextNode(content)];
		}
		#handleCopyButtonClick(code, layoutLineBreak, event) {
			const button = event.currentTarget;
			let text = code.innerText;
			if (code.lastChild === layoutLineBreak && text.endsWith('\n')) {
				text = text.slice(0, -1);
			}
			event.stopPropagation();
			if (navigator.clipboard && window.isSecureContext) {
				void navigator.clipboard.writeText(text);
			} else {
				const textarea = document.createElement('textarea');
				textarea.value = text;
				main_core.Dom.style(textarea, {
					position: 'fixed',
					left: '-9999px'
				});
				main_core.Dom.attr(textarea, 'aria-hidden', 'true');
				main_core.Dom.append(textarea, document.body);
				textarea.select();
				document.execCommand('copy');
				main_core.Dom.remove(textarea);
			}
			main_core.Dom.addClass(button, '--copied');
		}
	}
	function getCodeTokenNodes(tokens) {
		const nodes = [];
		tokens.forEach(token => {
			const partials = token.content.split(/([\t\n])/);
			const partialsLength = partials.length;
			for (let i = 0; i < partialsLength; i++) {
				const part = partials[i];
				if (part === '\n' || part === '\r\n') {
					nodes.push(document.createElement('br'));
				} else if (part === '\t') {
					nodes.push(document.createTextNode('\t'));
				} else if (part.length > 0) {
					const span = document.createElement('span');
					span.className = `ui-typography-token-${token.type}`;
					span.textContent = part;
					nodes.push(span);
				}
			}
		});
		return nodes;
	}

	class InlineCodeNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'icode',
				// the text inside comes as it is: the text formatter leaves code text alone
				convert() {
					return main_core.Dom.create({
						tag: 'code',
						attrs: {
							className: 'ui-typography-text-code'
						}
					});
				},
				...options
			});
		}
	}

	class LinkNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'url',
				before({
					node,
					formatter
				}) {
					if (formatter.isShortLinkEnabled()) {
						const isIncludeImg = node.getChildren().some(node => {
							return node.getName() === 'img';
						});
						if (!isIncludeImg) {
							const scheme = node.getScheme();
							const nodeContentLength = node.getPlainTextLength();
							const {
								shortLink
							} = formatter.getLinkSettings();
							if (nodeContentLength > shortLink.maxLength) {
								const sourceHref = LinkNodeFormatter.fetchNodeValue(node);
								const nodeRoot = scheme.createRoot({
									children: node.getChildren()
								});
								const [left, right] = nodeRoot.split({
									offset: shortLink.maxLength - shortLink.lastFragmentLength
								});
								const sourceRightFragmentLength = right.getPlainTextLength();
								const newLink = node.clone();
								newLink.setValue(sourceHref);
								if (sourceRightFragmentLength > shortLink.lastFragmentLength) {
									newLink.appendChild(...left.getChildren(), scheme.createText('...'));
									const [, lastFragment] = right.split({
										offset: sourceRightFragmentLength - shortLink.lastFragmentLength
									});
									newLink.appendChild(...lastFragment.getChildren());
									return newLink;
								}
								newLink.setChildren([...left.getChildren(), scheme.createText('...'), ...right.getChildren()]);
								return newLink;
							}
						}
					}
					return node;
				},
				convert({
					node,
					formatter
				}) {
					const sourceHref = (() => {
						const value = node.getValue();
						if (main_core.Type.isStringFilled(value)) {
							return value;
						}
						return node.getContent();
					})();
					if (ui_bbcode_parser.validateUrl(sourceHref)) {
						const {
							defaultTarget = '_blank',
							attributes
						} = formatter.getLinkSettings();
						return main_core.Dom.create({
							tag: 'a',
							attrs: {
								...attributes,
								href: sourceHref,
								target: defaultTarget,
								className: 'ui-typography-link'
							}
						});
					}
					return document.createDocumentFragment();
				},
				...options
			});
		}
		static fetchNodeValue(node) {
			const value = node.getValue();
			if (main_core.Type.isStringFilled(value)) {
				return value;
			}
			return node.toPlainText();
		}
	}

	class SpoilerNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'spoiler',
				convert({
					node
				}) {
					const value = node.getValue().trim();
					const title = main_core.Type.isStringFilled(value) ? value : main_core.Loc.getMessage('HTML_FORMATTER_SPOILER_TITLE');
					return main_core.Dom.create({
						tag: 'details',
						attrs: {
							className: 'ui-typography-spoiler ui-icon-set__scope'
						},
						children: [main_core.Dom.create({
							tag: 'summary',
							attrs: {
								className: 'ui-typography-spoiler-title'
							},
							text: title
						})]
					});
				},
				before({
					node
				}) {
					return normalizeTextNodes(node);
				},
				after({
					element
				}) {
					const [summary, ...content] = element.children;
					main_core.Dom.append(summary, element);
					main_core.Dom.append(main_core.Dom.create({
						tag: 'div',
						attrs: {
							className: 'ui-typography-spoiler-content'
						},
						dataset: {
							spoilerContent: 'true'
						},
						children: [...content]
					}), element);
					return element;
				},
				...options
			});
		}
	}

	class UserNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options) {
			super({
				name: 'user',
				convert({
					node,
					formatter
				}) {
					const mentionSettings = formatter.getMentionSettings();
					if (main_core.Type.isStringFilled(mentionSettings?.urlTemplate?.user)) {
						const urlTemplate = mentionSettings.urlTemplate.user;
						const replacePattern = /(#id#|#user_id#)/gi;
						const userUrl = urlTemplate.replaceAll(replacePattern, node.getValue());
						return main_core.Dom.create({
							tag: 'a',
							attrs: {
								href: userUrl,
								className: 'ui-typography-mention'
							},
							dataset: {
								mentionEntityId: 'user',
								mentionId: node.getValue()
							}
						});
					}
					return main_core.Dom.create({
						tag: 'span',
						attrs: {
							className: 'ui-typography-mention'
						},
						dataset: {
							mentionEntityId: 'user',
							mentionId: node.getValue()
						}
					});
				},
				...options
			});
		}
	}

	class DepartmentNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'department',
				convert({
					node,
					formatter
				}) {
					const mentionSettings = formatter.getMentionSettings();
					if (main_core.Type.isStringFilled(mentionSettings?.urlTemplate?.department)) {
						const urlTemplate = mentionSettings.urlTemplate.department;
						const departmentUrl = urlTemplate.replaceAll('#ID#', node.getValue());
						return main_core.Dom.create({
							tag: 'a',
							attrs: {
								href: departmentUrl,
								className: 'ui-typography-mention'
							},
							dataset: {
								mentionEntityId: 'department',
								mentionId: node.getValue()
							}
						});
					}
					return main_core.Dom.create({
						tag: 'span',
						attrs: {
							className: 'ui-typography-mention'
						},
						dataset: {
							mentionEntityId: 'department',
							mentionId: node.getValue()
						}
					});
				},
				...options
			});
		}
	}

	class ProjectNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'project',
				convert({
					node,
					formatter
				}) {
					const mentionSettings = formatter.getMentionSettings();
					if (main_core.Type.isStringFilled(mentionSettings?.urlTemplate?.project)) {
						const urlTemplate = mentionSettings.urlTemplate.project;
						const projectUrl = urlTemplate.replaceAll('#group_id#', node.getValue());
						return main_core.Dom.create({
							tag: 'a',
							attrs: {
								href: projectUrl,
								className: 'ui-typography-mention'
							},
							dataset: {
								mentionEntityId: 'project',
								mentionId: node.getValue()
							}
						});
					}
					return main_core.Dom.create({
						tag: 'span',
						attrs: {
							className: 'ui-typography-mention'
						},
						dataset: {
							mentionEntityId: 'project',
							mentionId: node.getValue()
						}
					});
				},
				...options
			});
		}
	}

	function createImageNode({
		src,
		width,
		height,
		alt = null,
		viewerAttrs = {}
	}) {
		const image = main_core.Dom.create({
			tag: 'img',
			// Keep src last. WebKit starts the request as soon as src is set, so loading must already be there:
			// consumers set request attributes (referrerpolicy) on the finished node and rely on the lazy start.
			attrs: {
				className: 'ui-typography-image',
				// Dom.create writes null as the text "null"
				...(width > 0 ? {
					width
				} : {}),
				loading: 'lazy',
				src
			},
			style: {
				aspectRatio: width > 0 && height > 0 ? `${width} / ${height}` : 'auto'
			},
			events: {
				error: event => {
					const img = event.target;
					img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
					main_core.Dom.addClass(img.parentNode, '--error ui-icon-set__scope');
				}
			}
		});

		// Not through attrs: Dom.create drops an attribute with an empty value, and alt="" must stay
		if (main_core.Type.isString(alt)) {
			image.setAttribute('alt', alt);
		}
		return main_core.Dom.create({
			tag: 'span',
			attrs: {
				className: 'ui-typography-image-container'
			},
			dataset: {
				decorator: true,
				// ui.typography shows it as the caption of a broken image: the transparent stub has no alt text to show
				...(main_core.Type.isStringFilled(alt) ? {
					alt
				} : {}),
				...viewerAttrs
			},
			children: [image]
		});
	}

	class ImageNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'img',
				convert({
					node
				}) {
					// [img]{url}[/img]
					// [img width={width} height={height}]{url}[/img]
					// [img width={width} height={height} alt="{alt}"]{url}[/img]
					const src = node.getContent().trim();
					let width = Number(node.getAttribute('width'));
					let height = Number(node.getAttribute('height'));
					width = main_core.Type.isNumber(width) && width > 0 ? Math.round(width) : null;
					height = main_core.Type.isNumber(height) && height > 0 ? Math.round(height) : null;
					if (ui_bbcode_parser.validateImageUrl(src)) {
						// createImageNode sets alt only for a string value
						return createImageNode({
							src,
							width,
							height,
							alt: node.getAttribute('alt')
						});
					}
					return document.createTextNode(node.toString());
				},
				...options
			});
		}
	}

	function createVideoNode({
		url,
		width,
		height,
		viewerAttrs = {},
		type
	}) {
		const video = main_core.Dom.create({
			tag: 'video',
			attrs: {
				controls: true,
				className: 'ui-typography-video-object',
				preload: 'metadata',
				playsinline: true,
				src: url,
				width
			},
			dataset: {
				decorator: true
			},
			style: {
				aspectRatio: width > 0 && height > 0 ? `${width} / ${height}` : 'auto'
			}
			/* children: [
				Dom.create({
					tag: 'source',
					attrs: {
						type,
						src: url,
					},
				}),
			], */
		});
		return main_core.Dom.create({
			tag: 'span',
			attrs: {
				className: 'ui-typography-video-container'
			},
			dataset: {
				decorator: true,
				...viewerAttrs
			},
			children: [video]
		});
	}

	class VideoNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			super({
				name: 'video',
				convert({
					node
				}) {
					// [video type={type} width={width} height={height}]{url}[/video]
					const src = ui_bbcode_parser.sanitizeUrl(node.getContent().trim());
					if (!ui_bbcode_parser.validateVideoUrl(src)) {
						return document.createTextNode(node.toString());
					}
					let width = Number(node.getAttribute('width'));
					let height = Number(node.getAttribute('height'));
					width = main_core.Type.isNumber(width) && width > 0 ? Math.round(width) : 560;
					height = main_core.Type.isNumber(height) && height > 0 ? Math.round(height) : 315;
					const url = /^https?:/.test(src) ? src : `https://${src.replace(/^\/\//, '')}`;
					const uri = new main_core.Uri(url);
					const trusted = ui_videoService.VideoService.createByHost(uri.getHost()) !== null;
					if (trusted) {
						const video = main_core.Dom.create({
							tag: 'iframe',
							attrs: {
								src,
								className: 'ui-typography-video-object',
								width,
								height: 'auto',
								frameborder: 0,
								allowfullscreen: true
							},
							style: {
								aspectRatio: `${width} / ${height}`
							}
						});
						return main_core.Dom.create({
							tag: 'span',
							attrs: {
								className: 'ui-typography-video-container'
							},
							dataset: {
								decorator: true
							},
							children: [video]
						});
					}

					// const path = uri.getPath();
					// const position: number = path.lastIndexOf('.');
					// const extension = position >= 0 ? path.slice(Math.max(0, position + 1)).toLowerCase() : '';
					// const type = ['mp4', 'webm', 'mov'].includes(extension) ? `video/${extension}` : null;

					return createVideoNode({
						url,
						width,
						height
					});
				},
				...options
			});
		}
	}

	class FileNodeFormatter extends ui_bbcode_formatter.NodeFormatter {
		constructor(options = {}) {
			const formatter = options.formatter;
			const fileMode = formatter.getFileMode();
			const viewerGroupBy = main_core.Text.getRandom();
			super({
				name: fileMode || '__unknown__',
				convert({
					node,
					data
				}) {
					if (fileMode === null) {
						return node;
					}
					// [DISK FILE ID=n14194]
					// [DISK FILE ID=14194]

					// [FILE ID=5b87ba3b-edb1-49df-a840-50d17b6c3e8c.fbbdd477d5ff19d61...a875e731fa89cfd1e1]
					// [FILE ID=14194]
					const serverFileId = node.getAttribute('id');
					const createTextNode = () => {
						return document.createTextNode(node.toString());
					};
					if (!main_core.Type.isStringFilled(serverFileId) || fileMode === 'disk' && !/^n?\d+$/i.test(serverFileId) || fileMode === 'file' && !/^(\d+|[\da-f-]{36}\.[\da-f]{32,})$/i.test(serverFileId)) {
						return createTextNode();
					}
					const info = data?.files?.find(file => {
						return file.serverFileId.toString() === serverFileId.toString() || `n${file.customData?.objectId.toString()}` === serverFileId.toString();
					});
					if (!info) {
						return createTextNode();
					}
					const viewerAttrsExist = main_core.Type.isPlainObject(info.viewerAttrs);
					const viewerAttrs = viewerAttrsExist ? {
						...info.viewerAttrs
					} : {};
					if (viewerAttrsExist && !main_core.Type.isStringFilled(viewerAttrs.viewerGroupBy) && main_core.Type.isUndefined(viewerAttrs.viewerSeparateItem)) {
						viewerAttrs.viewerGroupBy = viewerGroupBy;
					}
					if (info.isImage) {
						let width = main_core.Text.toInteger(node.getAttribute('width'));
						let height = main_core.Text.toInteger(node.getAttribute('height'));
						width = main_core.Type.isNumber(width) && width > 0 ? Math.round(width) : info.serverPreviewWidth;
						height = main_core.Type.isNumber(height) && height > 0 ? Math.round(height) : info.serverPreviewHeight;
						return createImageNode({
							width,
							height,
							src: info.serverPreviewUrl,
							viewerAttrs
						});
					}
					if (info.isVideo) {
						let width = Number(node.getAttribute('width'));
						let height = Number(node.getAttribute('height'));
						width = main_core.Type.isNumber(width) && width > 0 ? Math.round(width) : 600;
						height = main_core.Type.isNumber(height) && height > 0 ? Math.round(height) : null;
						return createVideoNode({
							url: info.downloadUrl,
							viewerAttrs,
							width,
							height
						});
					}
					return main_core.Dom.create({
						tag: 'a',
						attrs: {
							href: info.downloadUrl,
							className: 'ui-typography-link'
						},
						text: info.name || 'unknown',
						dataset: {
							fileId: info.serverFileId,
							fileInfo: JSON.stringify(info),
							...viewerAttrs
						}
					});
				},
				...options
			});
		}
	}

	var NodeFormatters = /*#__PURE__*/Object.freeze({
		__proto__: null,
		BoldNodeFormatter: BoldNodeFormatter,
		CodeNodeFormatter: CodeNodeFormatter,
		DepartmentNodeFormatter: DepartmentNodeFormatter,
		FileNodeFormatter: FileNodeFormatter,
		Heading1NodeFormatter: Heading1NodeFormatter,
		Heading2NodeFormatter: Heading2NodeFormatter,
		Heading3NodeFormatter: Heading3NodeFormatter,
		Heading4NodeFormatter: Heading4NodeFormatter,
		Heading5NodeFormatter: Heading5NodeFormatter,
		Heading6NodeFormatter: Heading6NodeFormatter,
		HrNodeFormatter: HrNodeFormatter,
		ImageNodeFormatter: ImageNodeFormatter,
		InlineCodeNodeFormatter: InlineCodeNodeFormatter,
		ItalicNodeFormatter: ItalicNodeFormatter,
		LinebreakNodeFormatter: LinebreakNodeFormatter,
		LinkNodeFormatter: LinkNodeFormatter,
		ListItemNodeFormatter: ListItemNodeFormatter,
		ListNodeFormatter: ListNodeFormatter,
		ParagraphNodeFormatter: ParagraphNodeFormatter,
		ProjectNodeFormatter: ProjectNodeFormatter,
		QuoteNodeFormatter: QuoteNodeFormatter,
		RootNodeFormatter: RootNodeFormatter,
		SpoilerNodeFormatter: SpoilerNodeFormatter,
		StrikethroughNodeFormatter: StrikethroughNodeFormatter,
		TabNodeFormatter: TabNodeFormatter,
		TableDataCellNodeFormatter: TableDataCellNodeFormatter,
		TableHeadCellNodeFormatter: TableHeadCellNodeFormatter,
		TableNodeFormatter: TableNodeFormatter,
		TableRowNodeFormatter: TableRowNodeFormatter,
		TextNodeFormatter: TextNodeFormatter,
		UnderlineNodeFormatter: UnderlineNodeFormatter,
		UserNodeFormatter: UserNodeFormatter,
		VideoNodeFormatter: VideoNodeFormatter
	});

	const globalSettings = main_core.Extension.getSettings('ui.bbcode.formatter.html-formatter');

	/**
	 * @memberOf BX.UI.BBCode.Formatter
	 */
	class HtmlFormatter extends ui_bbcode_formatter.Formatter {
		#linkSettings;
		#mentionSettings;
		#fileMode;
		#containerMode;
		#markEveryListItem;
		constructor(options = {}) {
			super();
			this.setLinkSettings({
				...globalSettings.linkSettings,
				...options.linkSettings
			});
			this.setMentionSettings({
				...globalSettings.mention,
				...options.mention
			});
			this.#fileMode = ['file', 'disk'].includes(options.fileMode) ? options.fileMode : null;
			this.#markEveryListItem = options.markEveryListItem === true;
			const defaultFormatters = Object.values(NodeFormatters).map(FormatterClass => {
				return new FormatterClass({
					formatter: this
				});
			});
			this.setContainerMode(options.containerMode);
			this.setNodeFormatters(defaultFormatters);
			this.setNodeFormatters(options.formatters);
		}
		isShortLinkEnabled() {
			const {
				shortLink
			} = this.getLinkSettings();
			return main_core.Type.isPlainObject(shortLink) && shortLink.enabled === true && main_core.Type.isInteger(shortLink.maxLength);
		}
		setLinkSettings(settings) {
			this.#linkSettings = {
				...settings
			};
		}
		getLinkSettings() {
			return this.#linkSettings;
		}
		getFileMode() {
			return this.#fileMode;
		}
		isMarkingEveryListItem() {
			return this.#markEveryListItem;
		}
		setMentionSettings(settings) {
			this.#mentionSettings = {
				...settings
			};
		}
		getMentionSettings() {
			return this.#mentionSettings;
		}
		setContainerMode(mode) {
			this.#containerMode = mode;
		}
		getContainerMode() {
			return this.#containerMode;
		}
		isElement(source) {
			if (source.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
				return true;
			}
			if (source.nodeType !== Node.ELEMENT_NODE || this.#isVoidElement(source)) {
				return false;
			}
			return main_core.Type.isUndefined(source.dataset.decorator);
		}
		#isVoidElement(source) {
			return ['img', 'br', 'hr', 'input'].includes(source.tagName.toLowerCase());
		}
		getDefaultUnknownNodeCallback(options) {
			return () => {
				return new ui_bbcode_formatter.NodeFormatter({
					name: 'unknown',
					before({
						node
					}) {
						const scheme = node.getScheme();
						if (node.isVoid()) {
							return scheme.createFragment({
								children: [scheme.createText(node.getOpeningTag())]
							});
						}
						return scheme.createFragment({
							children: [scheme.createText(node.getOpeningTag()), ...node.getChildren(), scheme.createText(node.getClosingTag())]
						});
					},
					convert() {
						return document.createDocumentFragment();
					}
				});
			};
		}
	}

	const HtmlFormatterComponent = {
		props: {
			bbcode: {
				type: String,
				default: ''
			},
			/** @type HtmlFormatterOptions */
			options: {
				type: Object,
				default: undefined
			},
			/** @type FormatterData */
			formatData: {
				type: Object,
				default: () => ({})
			}
		},
		beforeCreate() {
			this.htmlFormatter = null;
		},
		mounted() {
			this.format();
		},
		unmounted() {
			this.htmlFormatter = null;
		},
		watch: {
			bbcode() {
				this.format();
			},
			formatData() {
				this.format();
			}
		},
		methods: {
			format() {
				const result = this.getHtmlFormatter().format({
					source: this.bbcode,
					data: this.formatData
				});
				main_core.Dom.clean(this.$el);
				main_core.Dom.append(result, this.$el);
			},
			getHtmlFormatter() {
				this.htmlFormatter ??= new HtmlFormatter(this.options);
				return this.htmlFormatter;
			}
		},
		template: `
		<div class="ui-typography-container"></div>
	`
	};

	exports.HtmlFormatter = HtmlFormatter;
	exports.HtmlFormatterComponent = HtmlFormatterComponent;

})(this.BX.UI.BBCode.Formatter = this.BX.UI.BBCode.Formatter || {}, BX, BX.UI.BBCode, BX.UI.BBCode, BX.UI.Smiley, BX.UI.CodeParser, BX.UI.BBCode, BX.UI.VideoService);
//# sourceMappingURL=html-formatter.bundle.js.map
