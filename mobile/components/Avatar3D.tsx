/* eslint-disable react/no-unknown-property */
import React, { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber/native";
import { View } from "react-native";
import { useGLTF } from "@react-three/drei/native";
import { AVATAR_MODEL_URL } from "../src/config";

interface AvatarProps {
  shoulderCm: number;
  hipCm: number;
  bodyRatio?: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const MorphTargetAvatar = ({
  shoulderCm,
  hipCm,
  bodyRatio,
  modelUrl,
}: AvatarProps & { modelUrl: string }) => {
  const groupRef = useRef<any>(null);
  const gltf: any = useGLTF(modelUrl);
  const morphMeshRef = useRef<any>(null);
  const shoulderMorphIndexRef = useRef<number | null>(null);
  const torsoMorphIndexRef = useRef<number | null>(null);

  const resolvedRatio = useMemo(() => {
    if (bodyRatio && isFinite(bodyRatio) && bodyRatio > 0) return bodyRatio;
    return shoulderCm / Math.max(hipCm, 1);
  }, [bodyRatio, shoulderCm, hipCm]);

  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y += 0.008;
    }

    if (!morphMeshRef.current) {
      const meshWithMorph = gltf?.scene?.getObjectByProperty?.("isMesh", true);
      if (meshWithMorph?.morphTargetInfluences?.length) {
        morphMeshRef.current = meshWithMorph;
        const dict: Record<string, number> = meshWithMorph.morphTargetDictionary || {};
        for (const [name, idx] of Object.entries(dict)) {
          const lower = name.toLowerCase();
          if (shoulderMorphIndexRef.current == null && lower.includes("shoulder")) {
            shoulderMorphIndexRef.current = idx;
          }
          if (
            torsoMorphIndexRef.current == null &&
            (lower.includes("torso") || lower.includes("chest") || lower.includes("upper"))
          ) {
            torsoMorphIndexRef.current = idx;
          }
        }
      }
    }

    const target = clamp((resolvedRatio - 0.75) / (1.45 - 0.75), 0, 1);
    const mesh = morphMeshRef.current;
    if (mesh?.morphTargetInfluences) {
      const shoulderIdx = shoulderMorphIndexRef.current ?? 0;
      mesh.morphTargetInfluences[shoulderIdx] = target;
      if (torsoMorphIndexRef.current != null) {
        mesh.morphTargetInfluences[torsoMorphIndexRef.current] = clamp(target * 0.7, 0, 1);
      }
    }
  });

  return (
    <group ref={groupRef} position={[0, -1.05, 0]}>
      <primitive object={gltf.scene} scale={2.2} />
    </group>
  );
};

const Mannequin = ({ shoulderCm, hipCm }: AvatarProps) => {
  const groupRef = useRef<any>(null);

  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y += 0.01;
    }
  });

  // Convert real-world centimeters into Three.js viewport units.
  const scaleFactor = 30;
  const shoulderWidth3D = shoulderCm / scaleFactor;
  const hipWidth3D = hipCm / scaleFactor;

  return (
    <group ref={groupRef} position={[0, -1, 0]}>
      <mesh position={[0, 2.5, 0]}>
        <sphereGeometry args={[0.4, 32, 32]} />
        <meshStandardMaterial color="#d7c8ff" emissive="#5b3ec8" emissiveIntensity={0.45} roughness={0.25} />
      </mesh>

      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[shoulderWidth3D, 1.5, 0.8]} />
        <meshStandardMaterial color="#8be9fd" emissive="#1f6f8b" emissiveIntensity={0.25} roughness={0.35} />
      </mesh>

      <mesh position={[0, -0.2, 0]}>
        <boxGeometry args={[hipWidth3D, 1.0, 0.9]} />
        <meshStandardMaterial color="#50fa7b" emissive="#137333" emissiveIntensity={0.22} roughness={0.35} />
      </mesh>
    </group>
  );
};

export default function Avatar3D({
  shoulderCm,
  hipCm,
  bodyRatio,
  modelUrl: modelUrlProp,
}: {
  shoulderCm?: number;
  hipCm?: number;
  bodyRatio?: number;
  /** Override: backend-generated GLB URL (e.g. from /analyze avatar_url). Takes precedence over AVATAR_MODEL_URL. */
  modelUrl?: string | null;
}) {
  const safeShoulder = shoulderCm || 45;
  const safeHip = hipCm || 45;
  const modelUrl = modelUrlProp || AVATAR_MODEL_URL;
  const hasMorphModel = Boolean(modelUrl);

  return (
    <View
      style={{
        height: 350,
        width: "100%",
        backgroundColor: "#0A0A0A",
        borderRadius: 16,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: "#1A1A1A",
      }}
    >
      <Canvas camera={{ position: [0, 1, 5.2] }}>
        <ambientLight intensity={0.9} />
        <pointLight position={[10, 10, 10]} intensity={1.05} />
        <pointLight position={[-10, -10, -10]} intensity={0.45} />
        {hasMorphModel ? (
          <MorphTargetAvatar
            modelUrl={modelUrl}
            shoulderCm={safeShoulder}
            hipCm={safeHip}
            bodyRatio={bodyRatio}
          />
        ) : (
          <Mannequin shoulderCm={safeShoulder} hipCm={safeHip} />
        )}
      </Canvas>
    </View>
  );
}