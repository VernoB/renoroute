import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';

export function OrbitControls({
  minDistance = 1.2,
  maxDistance = 40,
}: {
  enablePan?: boolean;
  minDistance?: number;
  maxDistance?: number;
}) {
  const { camera, gl } = useThree();
  const state = useRef({
    theta: Math.PI / 4,
    phi: Math.PI / 3,
    radius: camera.position.length(),
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    const element = gl.domElement as HTMLCanvasElement | undefined;
    if (!element) {
      return;
    }
    const target = new Vector3(
      camera.position.x > 0 ? camera.position.x / 2 : 1,
      0,
      camera.position.z > 0 ? camera.position.z / 2 : 1,
    );

    const apply = () => {
      const { theta, phi, radius } = state.current;
      const clamped = Math.min(maxDistance, Math.max(minDistance, radius));
      state.current.radius = clamped;
      camera.position.set(
        target.x + clamped * Math.sin(phi) * Math.cos(theta),
        target.y + clamped * Math.cos(phi),
        target.z + clamped * Math.sin(phi) * Math.sin(theta),
      );
      camera.lookAt(target);
      camera.updateProjectionMatrix();
    };
    apply();

    const onDown = (event: PointerEvent) => {
      state.current.dragging = true;
      state.current.lastX = event.clientX;
      state.current.lastY = event.clientY;
    };
    const onMove = (event: PointerEvent) => {
      if (!state.current.dragging) {
        return;
      }
      const dx = event.clientX - state.current.lastX;
      const dy = event.clientY - state.current.lastY;
      state.current.lastX = event.clientX;
      state.current.lastY = event.clientY;
      state.current.theta -= dx * 0.01;
      state.current.phi = Math.min(Math.PI - 0.1, Math.max(0.1, state.current.phi - dy * 0.01));
      apply();
    };
    const onUp = () => {
      state.current.dragging = false;
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      state.current.radius *= event.deltaY > 0 ? 1.08 : 0.92;
      apply();
    };

    element.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      element.removeEventListener('wheel', onWheel);
    };
  }, [camera, gl, maxDistance, minDistance]);

  return null;
}
