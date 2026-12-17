/**
 * @module layout/ui/collapsible-text
 */
jn.define('layout/ui/collapsible-text', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { Loc } = require('loc');
	const { BBCodeParser } = require('bbcode/parser');
	const { BBCodeNode } = require('bbcode/model');
	const { Type } = require('type');
	const { stringify } = require('utils/string');

	// Android gives a tap to the parent View only while the text holds no link: a single [url] makes the
	// native text view install a movement method that consumes the gesture, so onClick of the wrapper is
	// never called. In such a text the toggle itself has to be a link — onLinkClick is the only channel
	// that still reaches JS there. iOS keeps working either way: its label is transparent outside a link.
	const TOGGLE_URL_PREFIX = 'bxcollapsibletext://toggle/';

	/**
	 * @class CollapsibleText
	 */
	class CollapsibleText extends LayoutComponent
	{
		/**
		 * @param {Object} props
		 * @param {Object} [props.style]
		 * @param {string} props.value
		 * @param {string|undefined} [props.placeholder]
		 * @param {boolean} [props.bbCodeMode = false]
		 * @param {boolean} [props.useBBCodeEditor = false]
		 * @param {boolean} [props.canExpand = true]
		 * @param {number} [props.maxLettersCount = 180]
		 * @param {number} [props.maxNewLineCount = 4]
		 * @param {Object} [props.containerStyle]
		 * @param {Function} [props.onLongClick]
		 * @param {Function} [props.onLinkClick]
		 * @param {onClick} [props.onClick]
		 * @param {string} [props.testId]
		 * @props {function} [props.onAfterExpand]
		 */
		constructor(props)
		{
			super(props);

			this.parser = new BBCodeParser();

			// the author of the text can write the service url by hand, so it carries a per-instance
			// nonce: otherwise such a link would hijack what a tap on it does. Two draws because one
			// can serialise to a single character, and a short url is guessable from the text.
			const nonce = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

			this.toggleUrl = TOGGLE_URL_PREFIX + nonce;

			this.state.expanded = false;
		}

		get value()
		{
			return stringify(this.props.value).trim();
		}

		get maxLettersCount()
		{
			return this.props.maxLettersCount ?? 180;
		}

		get maxNewLineCount()
		{
			return this.props.maxNewLineCount ?? 4;
		}

		get bbCodeMode()
		{
			if (Type.isBoolean(this.props.bbCodeMode))
			{
				return this.props.bbCodeMode;
			}

			return false;
		}

		get canExpand()
		{
			return this.props.canExpand ?? true;
		}

		render()
		{
			const {
				style,
				containerStyle,
				testId,
			} = this.props;

			const text = this.getPreparedText();

			return View(
				{
					testId: `${testId}_container`,
					style: {
						flexDirection: 'row',
						flexGrow: 1,
						...containerStyle,
					},
					onClick: this.isClickable() && (() => this.handleContentClick()),
					onLongClick: () => this.handleContentLongClick(),
				},
				BBCodeText({
					style,
					value: text,
					onLinkClick: this.getLinkClickHandler(text),
					testId,
				}),
			);
		}

		handleContentClick()
		{
			const {
				onClick,
				useBBCodeEditor = false,
			} = this.props;

			if (onClick && (useBBCodeEditor || !this.canExpand || !this.isExpandable()))
			{
				onClick();
			}
			else if (this.canExpand)
			{
				this.toggleExpand();
			}
		}

		/**
		 * @param {string} text - the text the component is about to render
		 * @returns {Function|null}
		 */
		getLinkClickHandler(text)
		{
			const { onLinkClick } = this.props;
			const passThrough = this.bbCodeMode ? onLinkClick : null;

			if (!text.includes(this.toggleUrl))
			{
				return passThrough;
			}

			return (payload) => {
				if (payload.url === this.toggleUrl)
				{
					this.handleContentClick();
				}
				else if (passThrough)
				{
					passThrough(payload);
				}
			};
		}

		isClickable()
		{
			const {
				onClick,
				useBBCodeEditor,
			} = this.props;

			const canClick = onClick && (useBBCodeEditor || !this.isExpandable());

			return Boolean(this.canExpand || canClick);
		}

		handleContentLongClick()
		{
			if (this.props.onLongClick)
			{
				this.props.onLongClick();
			}
		}

		getPreparedText()
		{
			if (!this.isExpandable())
			{
				return this.bbCodeMode ? this.value : this.getPlainText();
			}

			return this.getTextWithButton();
		}

		getTextWithButton()
		{
			if (this.state.expanded)
			{
				const content = this.bbCodeMode ? this.value : this.getPlainText();

				return content + this.getButton();
			}

			const cropped = this.bbCodeMode ? this.getCroppedBBCodeValue() : this.getCroppedValue();

			return `${cropped.trim()}... ${this.getButton()}`;
		}

		/**
		 * @returns {string}
		 */
		getButton()
		{
			const buttonColor = this.props.moreButtonColor ?? AppTheme.colors.base3;

			const buttonText = this.state.expanded
				? Loc.getMessage('COLLAPSIBLE_STRING_VIEW_LESS')
				: Loc.getMessage('COLLAPSIBLE_STRING_VIEW_MORE');

			// the space stays outside the link: a span broken by a line wrap loses a part of its tap area
			const label = this.hasLink()
				? `[url=${this.toggleUrl}]${buttonText}[/url]`
				: buttonText;

			return `[color=${buttonColor}] ${label}[/color]`;
		}

		/**
		 * The answer has to hold for both states at once. The collapsed text is re-serialised, and the
		 * parser turns a bare address into a [url] tag, while the expanded text goes out as it came in:
		 * a native view that has once shown a link keeps eating taps, so the toggle of the expanded text
		 * has to stay a link too, or the text can no longer be collapsed.
		 * @returns {boolean}
		 */
		hasLink()
		{
			if (!this.bbCodeMode)
			{
				return false;
			}

			const ast = this.parser.parse(this.value);

			return BBCodeNode.flattenAst(ast).some((node) => node.getName() === 'url');
		}

		/**
		 * @public
		 * @returns {string}
		 */
		getCroppedValue()
		{
			return this.getPlainText().slice(0, this.getCropPosition());
		}

		getPlainText()
		{
			const ast = this.parser.parse(this.value);

			return ast.toPlainText();
		}

		/**
		 * @public
		 * @returns {string}
		 */
		getCroppedBBCodeValue()
		{
			const ast = this.parser.parse(this.value);
			const cropPosition = this.getCropPosition();

			if (ast.getPlainTextLength() <= cropPosition)
			{
				return this.value;
			}
			const [leftTree] = ast.split({ offset: cropPosition });

			return leftTree.toString();
		}

		/**
		 * @public
		 * @returns {boolean}
		 */
		isExpandable()
		{
			const ast = this.parser.parse(this.value);

			return this.getCropPosition() < ast.getPlainTextLength();
		}

		/**
		 * @public
		 * @returns {Number}
		 */
		getCropPosition()
		{
			if (!this.maxNewLineCount)
			{
				return this.maxLettersCount;
			}

			const splittedText = this.getPlainText().split('\n', this.maxNewLineCount);
			const croppedValue = splittedText.join('\n');

			return Math.min(this.maxLettersCount, croppedValue.length);
		}

		toggleExpand()
		{
			if (this.isExpandable())
			{
				this.setState({ expanded: !this.state.expanded }, () => {
					this.onAfterExpand(this.state.expanded);
				});
			}
		}

		/**
		 * @param {boolean} expanded
		 */
		onAfterExpand(expanded)
		{
			if (this.props.onAfterExpand)
			{
				this.props.onAfterExpand(expanded);
			}
		}
	}

	CollapsibleText.propTypes = {
		style: PropTypes.object,
		value: PropTypes.string,
		useBBCodeEditor: PropTypes.bool,
		bbCodeMode: PropTypes.bool,
		canExpand: PropTypes.bool,
		maxLettersCount: PropTypes.number,
		maxNewLineCount: PropTypes.number,
		containerStyle: PropTypes.object,
		onLongClick: PropTypes.func,
		onLinkClick: PropTypes.func,
		onClick: PropTypes.func,
		testId: PropTypes.string,
	};

	module.exports = {
		CollapsibleText,
	};
});
