import { handleStudio } from '../server/studio.js';

export default {
  fetch(request) {
    return handleStudio(request);
  },
};
