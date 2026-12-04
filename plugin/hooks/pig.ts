import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawPig } from './minecraft';

export default mascot(drawPig, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
