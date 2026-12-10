/**
 * @module vibecode/catalog/src/create-view
 */
jn.define('vibecode/catalog/src/create-view', (require, exports, module) => {
	const { Color } = require('tokens');
	const { Type } = require('type');

	// The messages of the embedded VibeCode frame, the same as in the web catalog (embed-create).
	const EmbedMessage = Object.freeze({
		CLOSE: 'vibe:embed-close',
		OPEN_TARIFF: 'vibe:open-tariff',
		OPEN_TARIFF_ACK: 'vibe:open-tariff-ack',
	});
	const INCOMING_MESSAGES = new Set([EmbedMessage.CLOSE, EmbedMessage.OPEN_TARIFF]);

	/**
	 * The frame posts its messages to the parent document, and the parent here is the page of the web
	 * view, not the app. This script of that page passes the two known messages of the VibeCode origin
	 * to the app through the native bridge and answers the frame with the tariff acknowledgement once
	 * the app has handled the tariff, as the web catalog does.
	 *
	 * @param {string} allowedOrigin
	 * @return {string}
	 */
	function getBridgeScript(allowedOrigin)
	{
		const origin = JSON.stringify(allowedOrigin);
		const messages = JSON.stringify(EmbedMessage);

		// Literal script tags are relocated by Asset::moveJsToBody.
		return `
			\x3Cscript>(function(){
			var origin=${origin},m=${messages},tariffSources=[],attached=null;
			function bridge(){var b=window.BXNativeBridge;return b&&typeof b.sendEvent==='function'?b:null;}
			function nameOf(e){if(typeof e==='string'){return e;}e=e||{};return e.eventType||e.type||e.name||(e.data&&e.data.type)||'';}
			window.addEventListener('message',function(event){
			if(!origin||event.origin!==origin){return;}
			var type=event.data&&event.data.type,b=bridge();
			if((type!==m.CLOSE&&type!==m.OPEN_TARIFF)||!b){return;}
			if(type===m.OPEN_TARIFF&&event.source){tariffSources.push(event.source);}
			b.sendEvent(type,{});
			});
			function attach(){var b=bridge();if(!b||b===attached||typeof b.onReceiveEvent!=='function'){return;}attached=b;
			b.onReceiveEvent(function(event){if(nameOf(event)!==m.OPEN_TARIFF_ACK){return;}
			var source=tariffSources.shift();if(source){source.postMessage({type:m.OPEN_TARIFF_ACK},origin);}});}
			attach();document.addEventListener('BXNativeBridgeReady',attach);window.addEventListener('BXNativeBridgeReady',attach);
			})();\x3C/script>
		`;
	}

	/**
	 * @param {*} event as the web view hands it over
	 * @return {string} a known message of the frame or an empty string
	 */
	function readIncomingMessage(event)
	{
		const source = Type.isPlainObject(event) ? event : { eventType: event };
		const name = [source.eventType, source.type, source.name, source.data?.type]
			.find((value) => Type.isStringFilled(value));

		return INCOMING_MESSAGES.has(name) ? name : '';
	}

	/**
	 * The embedded app creation: the signed layout of the server with the bridge to the frame.
	 */
	class VibeCodeCatalogCreateView extends LayoutComponent
	{
		constructor(props)
		{
			super(props);
			this.webViewRef = null;
		}

		/**
		 * @param {*} event
		 * @return {Promise<void>}
		 */
		handleReceiveEvent = async (event) => {
			const message = readIncomingMessage(event);
			if (message === EmbedMessage.CLOSE)
			{
				this.props.onClose?.();

				return;
			}

			if (message === EmbedMessage.OPEN_TARIFF)
			{
				await this.props.onOpenTariff?.();
				// without the acknowledgement the frame opens the tariff in a new tab itself
				this.webViewRef?.sendEvent?.(EmbedMessage.OPEN_TARIFF_ACK, {});
			}
		};

		render()
		{
			return WebView({
				testId: this.props.testId,
				internalNavigationEnabled: true,
				style: {
					flex: 1,
					height: '100%',
					backgroundColor: Color.bgContentPrimary.toHex(),
				},
				data: {
					content: `${getBridgeScript(this.props.allowedOrigin ?? '')}${this.props.html}`,
					mimeType: 'text/html',
					charset: 'utf-8',
				},
				ref: (ref) => {
					this.webViewRef = ref;
				},
				onReceiveEvent: this.handleReceiveEvent,
			});
		}
	}

	module.exports = { VibeCodeCatalogCreateView, EmbedMessage };
});
