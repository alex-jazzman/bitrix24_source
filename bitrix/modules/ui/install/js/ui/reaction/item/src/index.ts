import * as VueComponents from './vue';

export { ReactionName } from './enums/reaction-name';
export { LottieAnimation } from './enums/animations';
export { ReactionTitle } from './enums/reaction-title';
export { Reaction, ReactionEvent, type EmojiOptions } from './reaction';

export const Vue: { readonly Reaction: typeof import('./vue').Reaction } = VueComponents;
