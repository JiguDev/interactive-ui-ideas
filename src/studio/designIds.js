import { PROJECT_ID } from './project.js';

export const BUILT_IN_IDS = ['404-water-tank', 'orbit-relay', 'signal-sequencer'];
export const BUILT_IN_REVISION = 'built-in';

export function isDesignId(id) {
  return typeof id === 'string' && (BUILT_IN_IDS.includes(id) || PROJECT_ID.test(id));
}

export function designRevision(design) {
  return design.revision || design.publishedAt || BUILT_IN_REVISION;
}
