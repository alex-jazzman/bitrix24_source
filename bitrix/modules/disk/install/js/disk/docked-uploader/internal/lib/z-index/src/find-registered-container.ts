import { ZIndexManager, type ZIndexComponent } from 'main.core.z-index-manager';

/**
 * The component of one node, looked up in the stack of document.body first.
 *
 * ZIndexManager.getComponent() finds the stack by the PARENT of the node, which holds only
 * as long as a surface is registered in the stack it is appended to. A sidepanel slider
 * breaks that: it registers its overlay in the stack of document.body
 * ({@see main/install/js/main/sidepanel/src/slider.ts} `getOrAddStack(document.body)`) but
 * appends it to its own target container, so on a page where that container is not the body
 * the manager looks into a stack the overlay is not in and answers null. The stack of
 * document.body is asked directly first: it is the one the widget itself lives in, hence the
 * only one where the order against the widget is decided.
 */
function findComponent(element: HTMLElement): ZIndexComponent | null
{
	return ZIndexManager.getStack(document.body)?.getComponent(element)
		?? ZIndexManager.getComponent(element)
		?? null;
}

/**
 * The nearest ancestor registered in a z-index stack - the node itself counts - is the
 * container of the surface that node belongs to: main.popup registers the popup container
 * and nothing inside it, a sidepanel slider registers its overlay. document.body is the
 * container of the stack, never a registered element, so it bounds the walk. getComponent()
 * suppresses its own warnings, so a node outside any stack costs nothing.
 */
export function findRegisteredContainer(node: HTMLElement | null | undefined): ZIndexComponent | null
{
	let current: HTMLElement | null | undefined = node;

	while (current && current !== document.body)
	{
		const component = findComponent(current);
		if (component)
		{
			return component;
		}

		current = current.parentElement;
	}

	return null;
}
