import {Loc} from 'main.core';
import {Loader} from 'main.loader';
import {Users} from 'disk.users';
import {announceAssertively, forgetAnnouncement, observeIntersection} from "../utils";
import Backend from '../backend';

export class Sharing
{
	id: Number;
	loader: ?Loader;
	node: Element;

	constructor(id, node)
	{
		this.id = id;
		this.node = node;
		this.init();
		this.observe();
	}

	init()
	{
		this.actionName = 'getShared';
	}

	observe() {
		observeIntersection(this.node, () => {
			this.showLoading();
			Backend
				[this.actionName](this.id)
				.then(({data}) => {
					this.hideLoading();
					this.renderData(data);
					this.node.removeAttribute('aria-busy');
					forgetAnnouncement();
				}, ({errors}) => {
					this.hideLoading();
					this.renderError(errors);
					this.node.removeAttribute('aria-busy');
				});
		});
	}

	renderError(errors)
	{
		const lines = [Loc.getMessage('DISK_DOCUMENTS_CELL_LOAD_ERROR')];
		(errors || []).forEach((error) => {
			if (error && error.message)
			{
				lines.push(error.message);
			}
		});

		// server messages go in as text: the cell must never render markup coming from the answer,
		// and a line of its own keeps the messages apart without a style of the cell
		this.node.textContent = '';
		lines.forEach((line) => {
			const lineNode = document.createElement('div');
			lineNode.textContent = line;
			this.node.appendChild(lineNode);
		});

		announceAssertively(lines.join(' '));
	}

	showLoading()
	{
		this.loader = (this.loader || new Loader({target: this.node, mode: 'inline', size: 20}));
		this.loader.show();
		this.node.dataset.bxLoading = 'Y';
	}

	hideLoading()
	{
		delete this.node.dataset.bxLoading;
		this.loader.hide();
	}

	renderData(data)
	{
		this.node.innerHTML = '';

		const res = new Users(data, null, {
			placeInGrid: true
		});
		this.node.appendChild(res.getContainer());
	}
}