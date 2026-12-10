;(function ()
{
	'use strict';
	BX.namespace('BX.Salescenter.UserConsent');

	BX.Salescenter.UserConsent = {
		init: function(parameters)
		{
			this.formNode = BX(parameters.formId);
			this.buttonNode = BX(parameters.buttonId);
			this.activeButtonNode = BX(parameters.activeButtonId);
			this.agreementBlockNode = BX(parameters.agreementBlockId);
			this.agreementNameIndex = 0;

			this.bindEvents();
			this.labelSelectors();
			this.makeLinkButtonsFocusable();
			// The selector of main adds agreement blocks by itself, they get their names and buttons as they appear.
			new MutationObserver(function() {
				this.labelSelectors();
				this.makeLinkButtonsFocusable();
			}.bind(this)).observe(this.agreementBlockNode, { childList: true, subtree: true });
		},

		bindEvents: function()
		{
			BX.bind(this.buttonNode, 'click', BX.proxy(this.saveUserConsent, this));
			BX.addCustomEvent('button-click', BX.proxy(this.turnOffWaitProp, this));

			BX.bind(this.activeButtonNode, 'change', BX.proxy(this.toggleAgreementBlock, this));
		},

		getAllFormData: function()
		{
			var prepared = BX.ajax.prepareForm(this.formNode),
				i;

			for (i in prepared.data)
			{
				if (prepared.data.hasOwnProperty(i) && i == '')
				{
					delete prepared.data[i];
				}
			}

			return !!prepared && prepared.data ? prepared.data : {};
		},

		saveUserConsent: function(e)
		{
			e.preventDefault();

			var formData = this.getAllFormData();

			BX.ajax.runComponentAction(
				'bitrix:salescenter.userconsent',
				'saveUserConsent',
				{
					mode: 'class',
					data: {
						formData: formData
					}
				}
			).then(function(response)
			{
				top.BX.SidePanel.Instance.close();
			});
		},

		turnOffWaitProp: function(button)
		{
			if (button.TYPE === 'save')
			{
				button.WAIT = false;
			}
		},

		toggleAgreementBlock: function()
		{
			// Set before the animation starts: a block on its way out must leave the Tab order at once.
			this.setBlockInert(!this.activeButtonNode.checked);
			BX.animationHandler.fadeSlideToggleByClass(this.agreementBlockNode)
		},

		setBlockInert: function(isInert)
		{
			if (isInert)
			{
				this.agreementBlockNode.setAttribute('inert', '');
			}
			else
			{
				this.agreementBlockNode.removeAttribute('inert');
			}
		},

		// The list of main has no label of its own: it is named by the visible caption next to it.
		labelSelectors: function()
		{
			var blocks = this.agreementBlockNode.querySelectorAll('.main-user-consent-selector-block');
			for (var i = 0; i < blocks.length; i++)
			{
				var select = blocks[i].querySelector('select.main-user-consent-selector-block-input-item');
				var caption = blocks[i].querySelector('.main-user-consent-selector-block-name');
				if (!select || !caption || select.hasAttribute('aria-labelledby'))
				{
					continue;
				}

				if (!caption.id)
				{
					caption.id = 'salescenter-userconsent-agreement-name-' + (++this.agreementNameIndex);
				}
				select.setAttribute('aria-labelledby', caption.id);
			}
		},

		// The links «add» and «delete» of main have no href: Tab skips them and the keyboard cannot press them.
		makeLinkButtonsFocusable: function()
		{
			var links = this.agreementBlockNode.querySelectorAll('a[data-bx-link-add], a[data-bx-delete]');
			for (var i = 0; i < links.length; i++)
			{
				var link = links[i];
				if (link.hasAttribute('href') || link.hasAttribute('tabindex'))
				{
					continue;
				}

				link.setAttribute('role', 'button');
				link.setAttribute('tabindex', '0');
				BX.addClass(link, 'salescenter-a11y-focusable');
				BX.bind(link, 'keydown', this.onLinkButtonKeyDown.bind(this));
				if (link.hasAttribute('data-bx-delete'))
				{
					BX.bind(link, 'click', this.onDeleteClick.bind(this));
				}
			}
		},

		onLinkButtonKeyDown: function(event)
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			event.preventDefault();
			if (!event.repeat)
			{
				event.currentTarget.click();
			}
		},

		// main removes the block together with its focused delete link; the focus goes on to the add link.
		onDeleteClick: function(event)
		{
			var link = event.currentTarget;
			setTimeout(function() {
				var addLink = this.agreementBlockNode.querySelector('a[data-bx-link-add]');
				if (!link.isConnected && addLink && BX.UI.Accessibility.FocusNavigator.isFocusLost())
				{
					BX.UI.Accessibility.FocusNavigator.restoreFocus(addLink, { preventScroll: true });
				}
			}.bind(this), 0);
		}
	}
})();

window.BX.animationHandler = {
	animations: [],
	animate: function(params) //creates animation
	{
		params = params || {};
		var node = params.node || null;
		var p = new BX.Promise();
		params.transition = params.transition || BX.easing.transitions.linear;

		if(!BX.type.isElementNode(node))
		{
			p.reject();
			return p;
		}

		var duration = params.duration || 300;

		// add or get animation
		var anim = null;
		for(var k in BX.animationHandler.animations)
		{
			if(BX.animationHandler.animations[k].node == node)
			{
				anim = BX.animationHandler.animations[k];
				break;
			}
		}

		if(anim === null)
		{
			var easing = new BX.easing({
				duration : duration,
				start: params.start,
				finish: params.finish,
				transition: params.transition,
				step : params.step,
				complete: function()
				{
					// cleanup animation
					for(var k in BX.animationHandler.animations)
					{
						if(BX.animationHandler.animations[k].node == node)
						{
							BX.animationHandler.animations[k].easing = null;
							BX.animationHandler.animations[k].node = null;

							BX.animationHandler.animations.splice(k, 1);

							break;
						}
					}

					node = null;
					anim = null;

					params.complete.call(this);

					if(p)
					{
						p.fulfill();
					}
				}
			});
			anim = {node: node, easing: easing};
			anim.easing.animate();

			BX.animationHandler.animations.push(anim);
		}
		else
		{
			anim.easing.stop(true);
			params.duplicate.call(this);

			if(p)
			{
				p.reject();
			}
		}

		return p;
	},
	animateShowHide: function(params) //node toggle event handler method
	{
		params = params || {};
		var node = params.node || null;
		params.transition = params.transition || BX.easing.transitions.linear;

		if(!BX.type.isElementNode(node))
		{
			var p = new BX.Promise();
			p.reject();
			return p;
		}

		var invisible = BX.hasClass(node, 'invisible');
		var way = (typeof params.way == 'undefined' || params.way === null) ? invisible : !!params.way;

		if(invisible != way)
		{
			var p = new BX.Promise();
			p.resolve();
			return p;
		}

		var toShow = params.toShow || {};
		var toHide = params.toHide || {};

		return BX.animationHandler.animate({
			node: node,
			duration: params.duration,
			start: !way ? toShow : toHide,
			finish: way ? toShow : toHide,
			transition: params.transition,
			complete: function(){
				BX[!way ? 'addClass' : 'removeClass'](node, 'invisible');
				node.style.cssText = '';

				if(BX.type.isFunction(params.complete))
				{
					params.complete.call(this);
				}
			},
			duplicate: function(){
				BX[way ? 'addClass' : 'removeClass'](node, 'invisible');
				node.style.cssText = '';
				if(BX.type.isFunction(params.duplicate))
				{
					params.duplicate.call(this);
				}
			},
			step: function(state){

				if(typeof state.opacity != 'undefined')
				{
					node.style.opacity = state.opacity/100;
				}
				if(typeof state.height != 'undefined')
				{
					node.style.height = state.height+'px';
				}
				if(typeof state.width != 'undefined')
				{
					node.style.width = state.width+'px';
				}
			}
		});
	},
	fadeSlideToggleByClass: function(node, way, duration, onComplete) //node toggle event handler call with params
	{
		return BX.animationHandler.animateShowHide({
			node: node,
			duration: duration,
			toShow: {opacity: 100, height: BX.animationHandler.getInvisibleSize(node).height},
			toHide: {opacity: 0, height: 0},
			complete: onComplete,
			way: way //false - addClass, true - removeClass
		});
	},
	getInvisibleSize: function(node) //automatically calculates node height
	{
		var invisible = BX.hasClass(node, 'invisible');

		if(invisible)
		{
			BX.removeClass(node, 'invisible');
		}
		var p = BX.pos(node);
		if(invisible)
		{
			BX.addClass(node, 'invisible');
		}

		return p;
	}
};