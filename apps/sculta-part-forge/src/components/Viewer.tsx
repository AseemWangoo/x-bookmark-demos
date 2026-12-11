import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

type ViewerProps = {
  glb: Uint8Array | null;
};

export function Viewer({ glb }: ViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const loadRef = useRef<((bytes: Uint8Array | null) => void) | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "Rotatable preview of the exported GLB");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    host.append(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#14171c");
    const camera = new THREE.PerspectiveCamera(40, 1, 0.001, 10);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0, 0);

    scene.add(new THREE.HemisphereLight("#f7f8fb", "#2c3138", 1.15));
    const key = new THREE.DirectionalLight("#ffffff", 2.4);
    key.position.set(3, 5, 2);
    const fill = new THREE.DirectionalLight("#8fb4d8", 0.7);
    fill.position.set(-3, 1.5, -2);
    scene.add(key, fill);

    // 200 mm grid, 10 mm cells. GLB units are meters. The grid stays fixed so edits read against it.
    const grid = new THREE.GridHelper(0.2, 20, "#4a5568", "#2a3038");
    scene.add(grid);

    let model: THREE.Object3D | null = null;
    const loader = new GLTFLoader();
    let disposed = false;

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width === 0 || height === 0) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const clearModel = () => {
      if (!model) return;
      scene.remove(model);
      disposeObject(model);
      model = null;
    };

    loadRef.current = (bytes) => {
      clearModel();
      if (!bytes) return;
      const copy = new Uint8Array(bytes);
      loader.parse(
        copy.buffer,
        "",
        (gltf) => {
          if (disposed) {
            disposeObject(gltf.scene);
            return;
          }
          clearModel();
          model = gltf.scene;
          frameObject(model, camera, controls);
          scene.add(model);
        },
        () => {
          clearModel();
        },
      );
    };

    let frame = 0;
    const tick = () => {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      loadRef.current = null;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      clearModel();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    loadRef.current?.(glb);
  }, [glb]);

  return (
    <div className="relative h-full min-h-[360px] overflow-hidden rounded-xl border bg-[#14171c]">
      <div ref={hostRef} className="absolute inset-0" />
      <p className="pointer-events-none absolute bottom-3 left-3 text-xs text-white/70">
        Drag to rotate · scroll to zoom · right-drag to pan
      </p>
    </div>
  );
}

function frameObject(object: THREE.Object3D, camera: THREE.PerspectiveCamera, controls: OrbitControls): void {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  object.position.sub(center);
  object.position.y += size.y / 2;
  const radius = Math.max(0.5 * Math.hypot(size.x, size.y, size.z), 0.005);
  const distance = (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.45;
  const focusY = size.y / 2;
  camera.near = Math.max(distance / 200, 1e-4);
  camera.far = distance * 40;
  camera.position.set(distance * 0.9, focusY + distance * 0.42, distance);
  camera.lookAt(0, focusY, 0);
  controls.target.set(0, focusY, 0);
  controls.update();
  camera.updateProjectionMatrix();
}

function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const material = child.material;
    if (Array.isArray(material)) {
      for (const item of material) item.dispose();
    } else {
      material.dispose();
    }
  });
}
