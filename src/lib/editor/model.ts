export interface FilterState {
  brightness: number; // percent, 100 = neutral
  contrast: number; // percent, 100 = neutral
  saturation: number; // percent, 100 = neutral
  grayscale: number; // percent, 0 = neutral
}

export interface CropState {
  zoom: number; // 1..4
  panX: number; // -1..1 (fraction of half canvas)
  panY: number;
  rotate: 0 | 90 | 180 | 270;
}

export type StickerMaskShape = 'none' | 'square' | 'circle' | 'heart' | 'star' | 'hexagon';

export interface OverlayShape {
  id: string;
  type: 'rect' | 'ellipse';
  x: number; // 0..1 top-left of bounding box
  y: number;
  w: number; // 0..1
  h: number;
  color: string;
  opacity: number; // 0..1
}

export interface ImageLayer {
  id: string;
  src: string; // displayable URL for the overlay image
  x: number; // center, 0..1
  y: number;
  size: number; // width as fraction of 512
  aspect: number; // height / width
  rotation: number; // degrees
  opacity: number;
}

export interface TextLayer {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number; // px at 512
  color: string;
  strokeColor: string;
  strokeWidth: number; // px at 512, 0 = no stroke
}

export interface EmojiLayer {
  id: string;
  emoji: string;
  x: number;
  y: number;
  size: number; // px at 512
  rotation: number; // degrees
}

export interface Stroke {
  id: string;
  color: string;
  width: number; // px at 512
  points: Array<{ x: number; y: number }>;
}

export interface EditorModel {
  topCaption: string;
  bottomCaption: string;
  filters: FilterState;
  crop: CropState;
  mask: StickerMaskShape;
  removeBg: boolean;
  bgTolerance: number;
  shapes: OverlayShape[];
  images: ImageLayer[];
  texts: TextLayer[];
  emojis: EmojiLayer[];
  strokes: Stroke[];
}

export const EDITOR_SIZE = 512;

export function defaultEditorModel(): EditorModel {
  return {
    topCaption: '',
    bottomCaption: '',
    filters: { brightness: 100, contrast: 100, saturation: 100, grayscale: 0 },
    crop: { zoom: 1, panX: 0, panY: 0, rotate: 0 },
    mask: 'none',
    removeBg: false,
    bgTolerance: 34,
    shapes: [],
    images: [],
    texts: [],
    emojis: [],
    strokes: [],
  };
}

let seq = 0;
export function editorId(prefix = 'el'): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function filterCss(f: FilterState): string {
  return `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%) grayscale(${f.grayscale}%)`;
}
