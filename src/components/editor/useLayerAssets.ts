import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImageLayer } from '../../lib/editor/model';

/**
 * Loads overlay image layers into HTMLImageElements keyed by layer id.
 * `getImage` is stable and can be called from any render loop; `version` bumps when an image finishes loading.
 */
export function useLayerAssets(images: ImageLayer[]): { getImage: (id: string) => CanvasImageSource | null; version: number } {
  const mapRef = useRef(new Map<string, HTMLImageElement>());
  const loadingRef = useRef(new Map<string, HTMLImageElement>());
  const mountedRef = useRef(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const keep = new Set(images.map((i) => i.id));
    let changed = false;
    for (const key of [...map.keys()]) {
      if (!keep.has(key)) {
        map.delete(key);
        changed = true;
      }
    }
    for (const key of [...loadingRef.current.keys()]) {
      if (!keep.has(key)) loadingRef.current.delete(key);
    }
    for (const layer of images) {
      if (map.has(layer.id) || loadingRef.current.has(layer.id)) continue;
      const img = new Image();
      loadingRef.current.set(layer.id, img);
      img.onload = () => {
        if (loadingRef.current.get(layer.id) !== img) return;
        loadingRef.current.delete(layer.id);
        map.set(layer.id, img);
        if (mountedRef.current) setVersion((v) => v + 1);
      };
      img.onerror = () => {
        if (loadingRef.current.get(layer.id) === img) loadingRef.current.delete(layer.id);
      };
      img.src = layer.src;
    }
    if (changed) setVersion((v) => v + 1);
  }, [images]);

  const getImage = useCallback((id: string): CanvasImageSource | null => mapRef.current.get(id) ?? null, []);
  return { getImage, version };
}
