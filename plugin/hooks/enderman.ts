import { mascot, MINECRAFT_ZOOM } from './sprite';
import { drawEnderman } from './minecraft';

export default mascot(drawEnderman, { zoom: MINECRAFT_ZOOM, ownOverlays: true });
