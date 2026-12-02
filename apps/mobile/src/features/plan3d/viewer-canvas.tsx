import type { RoomPlanInput } from '@renoroute/shared';
import { Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { loadOptionalModule } from '@/lib/optional-native';

import { FloorPlan2d } from './floor-plan-2d';

type ViewerCanvasProps = {
  plan: RoomPlanInput;
  materials?: Record<string, string>;
  quantities: { floorM2: number; wallM2: number; ceilingM2: number };
  onGlReady?: (ready: boolean) => void;
  canvasRef?: { current: HTMLCanvasElement | null };
};

type FiberModule = {
  Canvas: ComponentType<{
    style?: object;
    children?: ReactNode;
    camera?: { position: [number, number, number]; fov?: number };
    onCreated?: (state: { gl: { domElement?: HTMLCanvasElement } }) => void;
  }>;
};

export function ViewerCanvas(props: ViewerCanvasProps) {
  const [mode, setMode] = useState<'loading' | '3d' | '2d'>('loading');
  const [scene, setScene] = useState<ReactNode>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const fiber = await loadOptionalModule<FiberModule>(
        'R3F',
        () => import('@react-three/fiber'),
      );
      if (cancelled) {
        return;
      }
      if (!fiber?.Canvas) {
        setMode('2d');
        props.onGlReady?.(false);
        return;
      }
      if (Platform.OS !== 'web') {
        const gl = await loadOptionalModule('ExpoGL', () => import('expo-gl'));
        if (cancelled) {
          return;
        }
        if (!gl) {
          setMode('2d');
          props.onGlReady?.(false);
          return;
        }
      }
      const [{ RoomMesh }, { OrbitControls }] = await Promise.all([
        import('./room-mesh'),
        import('./orbit-controls'),
      ]);
      if (cancelled) {
        return;
      }
      const length = props.plan.lengthCm / 100;
      const width = props.plan.widthCm / 100;
      const height = props.plan.heightCm / 100;
      const cameraDistance = Math.max(length, width, height) * 1.8;
      const Canvas = fiber.Canvas;
      setScene(
        <View className="h-72 overflow-hidden rounded-lg bg-surface" testID="plan3d-viewer">
          <Canvas
            camera={{ position: [cameraDistance, cameraDistance * 0.7, cameraDistance], fov: 45 }}
            onCreated={(state) => {
              if (props.canvasRef && state.gl.domElement) {
                props.canvasRef.current = state.gl.domElement;
              }
            }}
            style={{ flex: 1, width: '100%', height: '100%', minHeight: 288 }}
          >
            <Suspense fallback={null}>
              <RoomMesh materials={props.materials} plan={props.plan} />
              <OrbitControls maxDistance={cameraDistance * 3} minDistance={1.2} />
            </Suspense>
          </Canvas>
        </View>,
      );
      setMode('3d');
      props.onGlReady?.(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [props]);

  if (mode !== '3d' || !scene) {
    return (
      <FloorPlan2d
        heightCm={props.plan.heightCm}
        lengthCm={props.plan.lengthCm}
        quantities={props.quantities}
        widthCm={props.plan.widthCm}
      />
    );
  }

  return (
    <View className="gap-3">
      {scene}
      <FloorPlan2d
        heightCm={props.plan.heightCm}
        lengthCm={props.plan.lengthCm}
        quantities={props.quantities}
        widthCm={props.plan.widthCm}
      />
    </View>
  );
}
