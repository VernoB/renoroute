import { buildRoomModel, type RoomPlanInput } from '@renoroute/shared';
import { useMemo } from 'react';

type RoomMeshProps = {
  plan: RoomPlanInput;
  materials?: Record<string, string>;
};

const DOUBLE_SIDE = 2;
const FLOOR_COLOR = '#D8CBB5';
const CEILING_COLOR = '#F4F1EA';
const WALL_COLOR = '#E8E2D6';

export function RoomMesh({ plan, materials = {} }: RoomMeshProps) {
  const model = useMemo(() => buildRoomModel(plan), [plan]);
  const length = plan.lengthCm / 100;
  const width = plan.widthCm / 100;
  const height = plan.heightCm / 100;

  return (
    <group>
      <ambientLight intensity={0.55} />
      <directionalLight intensity={0.85} position={[length, height * 2, width]} />
      {model.surfaces.map((surface) => {
        const color =
          materials[surface.id] ??
          (surface.kind === 'floor'
            ? FLOOR_COLOR
            : surface.kind === 'ceiling'
              ? CEILING_COLOR
              : WALL_COLOR);
        if (surface.kind === 'floor') {
          return (
            <mesh
              key={surface.id}
              position={[length / 2, 0, width / 2]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <planeGeometry args={[length, width]} />
              <meshStandardMaterial color={color} />
            </mesh>
          );
        }
        if (surface.kind === 'ceiling') {
          return (
            <mesh
              key={surface.id}
              position={[length / 2, height, width / 2]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <planeGeometry args={[length, width]} />
              <meshStandardMaterial color={color} side={DOUBLE_SIDE} />
            </mesh>
          );
        }
        return (
          <WallMesh
            color={color}
            height={height}
            key={surface.id}
            length={length}
            surface={surface}
            width={width}
          />
        );
      })}
    </group>
  );
}

function WallMesh({
  surface,
  length,
  width,
  height,
  color,
}: {
  surface: ReturnType<typeof buildRoomModel>['surfaces'][number];
  length: number;
  width: number;
  height: number;
  color: string;
}) {
  const wall = surface.wall ?? 'N';
  const position: [number, number, number] =
    wall === 'N'
      ? [length / 2, height / 2, 0]
      : wall === 'S'
        ? [length / 2, height / 2, width]
        : wall === 'E'
          ? [length, height / 2, width / 2]
          : [0, height / 2, width / 2];
  const rotation: [number, number, number] =
    wall === 'N'
      ? [0, 0, 0]
      : wall === 'S'
        ? [0, Math.PI, 0]
        : wall === 'E'
          ? [0, -Math.PI / 2, 0]
          : [0, Math.PI / 2, 0];
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[surface.widthM, height]} />
      <meshStandardMaterial color={color} side={DOUBLE_SIDE} />
    </mesh>
  );
}
