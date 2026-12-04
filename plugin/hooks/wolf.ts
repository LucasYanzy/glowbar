import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawWolf } from './minecraft';

export default mascot(drawWolf, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
