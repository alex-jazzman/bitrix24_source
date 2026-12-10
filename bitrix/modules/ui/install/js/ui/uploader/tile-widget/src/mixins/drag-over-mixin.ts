import { Dom, Event } from 'main.core';
import { hasDataTransferOnlyFiles } from 'ui.uploader.core';

type DropBinding = {
	value: unknown;
	instance: { dragOver: boolean };
};
/**
 * @memberof BX.UI.Uploader
 */
export const DragOverMixin = {
	directives: {
		drop: {
			beforeMount(el: HTMLElement, binding: DropBinding, vnode: unknown): void
			{
				if (binding.value === false)
				{
					return;
				}

				const { instance } = binding;

				function addClass(): void
				{
					instance.dragOver = true;
					Dom.addClass(el, '--drag-over');
				}

				function removeClass(): void
				{
					instance.dragOver = false;
					Dom.removeClass(el, '--drag-over');
				}

				let lastEnterTarget: EventTarget | null = null;
				Event.bind(el, 'dragenter', (event: DragEvent): void => {
					hasDataTransferOnlyFiles(event.dataTransfer as DataTransfer, false)
						.then((success): void => {
							if (success)
							{
								event.preventDefault();
								event.stopPropagation();

								lastEnterTarget = event.target;
								addClass();
							}
						})
						.catch(() => {
							// no-op
						});
				});

				Event.bind(el, 'dragleave', (event: DragEvent): void => {
					event.preventDefault();
					event.stopPropagation();

					if (lastEnterTarget === event.target)
					{
						removeClass();
					}
				});

				Event.bind(el, 'drop', (event: DragEvent): void => {
					removeClass();
				});
			},

			unmounted(el: HTMLElement, binding: DropBinding, vnode: unknown): void
			{
				if (binding.value === false)
				{
					return;
				}

				const { instance } = binding;

				instance.dragOver = false;
				Event.unbindAll(el, 'dragenter');
				Event.unbindAll(el, 'dragleave');
				Event.unbindAll(el, 'drop');
			},
		},
	},
	data()
	{
		return {
			dragOver: false,
		};
	},
};
