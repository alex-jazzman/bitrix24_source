;(function() {
	"use strict";

	if (document.querySelector('.landing-edit-mode') === null)
	{
		BX.addCustomEvent("BX.Landing.Block:init", function(event)
		{
			if (event.block.querySelector("[class^='landing-block-faq-']") !== null)
			{
				initCard(event.block);
			}
		});
	}

	function initCard(block)
	{
		const cards = block.querySelectorAll('.landing-block-card');
		cards.forEach(function(card) {
			if (BX.Dom.hasClass(card, 'active'))
			{
				BX.Dom.removeClass(card, 'active');
			}
			if (card.querySelector('.landing-block-faq-visible'))
			{
				card.querySelector('.landing-block-faq-visible').onclick = function() {
					if (!BX.Dom.hasClass(card, 'active'))
					{
						if (BX.Dom.hasClass(card, 'faq-single-mode'))
						{
							cards.forEach(function(card) {
								BX.Dom.removeClass(card, 'active');
							})
						}
						BX.Dom.addClass(card, 'active');
					}
					else
					{
						BX.Dom.removeClass(card, 'active');
					}
					adjustContainerHeight(block);
				};
			}
		})

		if (block.querySelector('.landing-block-faq-4') !== null)
		{
			BX.Event.bind(window, 'resize', function() {
				adjustContainerHeight(block);
			});
		}
	}

	function adjustContainerHeight(block)
	{
		const container = block.querySelector('.landing-block-faq-4 .g-pos-rel');
		if (container === null)
		{
			return;
		}

		const content = container.querySelector('.landing-block-card.active .landing-block-faq-hidden');
		const style = content === null ? null : getComputedStyle(content);
		if (style === null || style.position !== 'absolute')
		{
			BX.Dom.style(container, 'min-height', null);
			return;
		}

		const height = content.scrollHeight + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
		// the opened content is absolutely positioned at top: 30% of the container (see faq.css),
		// so the container has to grow until the content fits into its remaining 70%
		BX.Dom.style(container, 'min-height', Math.ceil(height / 0.7) + 'px');
	}
})();