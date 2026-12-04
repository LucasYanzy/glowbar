import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawSteve } from './minecraft';

export default mascot(drawSteve, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
