// @react-three/fiber v8 (the React 18 line) registers its 3D elements on the global JSX namespace,
// but @types/react 19 reads React.JSX. Point React.JSX at the same elements so <mesh>, <group>… type-check.
import type { ThreeElements } from '@react-three/fiber';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
}
