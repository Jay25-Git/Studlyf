import React, { useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import * as THREE from 'three';
import { FlatBSTNode } from './types';
import { BSTNodeCube } from './BSTNodeCube';
import { TreeLine } from './TreeLine';

function SkyGradient() {
  const mesh = useRef<THREE.Mesh>(null);
  const shader = useMemo(() => ({
    uniforms: { topColor: { value: new THREE.Color('#0b0b0b') }, bottomColor: { value: new THREE.Color('#121212') } },
    vertexShader: 'varying vec3 vWorldPosition; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vWorldPosition=wp.xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'uniform vec3 topColor; uniform vec3 bottomColor; varying vec3 vWorldPosition; void main(){ float h=normalize(vWorldPosition).y*0.5+0.5; gl_FragColor=vec4(mix(bottomColor,topColor,h),1.0);} ',
  }), []);
  return (<mesh ref={mesh}><sphereGeometry args={[100, 32, 32]} /><shaderMaterial {...shader} side={THREE.BackSide} depthWrite={false} /></mesh>);
}

interface SceneProps {
  flatNodes: FlatBSTNode[];
}

export default function Scene({ flatNodes }: SceneProps) {
  return (
    <Canvas camera={{ position: [0, 6, 18], fov: 50 }} style={{ position: 'absolute', inset: 0 }}>
      <SkyGradient />
      <ambientLight intensity={0.4} color="#7FD3A0" />
      <directionalLight position={[10, 15, 10]} intensity={0.6} color="#7FD3A0" />
      <Grid args={[60, 60]} cellSize={1} cellThickness={0.5} cellColor="#1F8A4C" sectionSize={5} sectionThickness={1} sectionColor="#1F8A4C" fadeDistance={40} fadeStrength={1} position={[0, -0.01, 0]} infiniteGrid />
      {flatNodes.map((node) => <BSTNodeCube key={node.id} node={node} />)}
      {flatNodes.filter((n) => n.parentId).map((node) => <TreeLine key={`line-${node.id}`} fromX={node.parentX} fromY={node.parentY} toX={node.x} toY={node.y} />)}
      <OrbitControls enablePan enableZoom enableRotate minDistance={5} maxDistance={40} />
    </Canvas>
  );
}

