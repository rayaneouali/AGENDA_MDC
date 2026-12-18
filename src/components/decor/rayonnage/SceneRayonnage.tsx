"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { construireRayonnage, DIM, distanceCadrage, type Boite, type Emplacement, type Vue } from "./geometrie";

/**
 * Le décor 3D : des racks à palettes (une couleur de lisse par section), un petit
 * drone qui inventorie les rayons (les cartons s'éclairent à son passage) et un
 * chariot invisible qui range puis retire un carton de temps en temps.
 *
 * Chargé à la demande par DecorRayonnage, qui décide aussi s'il doit tourner
 * (à l'écran, onglet visible, animations autorisées).
 */
export type ProprietesScene = {
  vue: Vue;
  travees: number;
  couleurs: string[];
  /** Version téléphone : moins de détails, 30 images/s, pas d'anticrénelage. */
  leger: boolean;
  /** false : l'image est figée (décor hors de l'écran, onglet en arrière-plan). */
  actif: boolean;
  /** Appelé après la première image : DecorRayonnage peut alors faire apparaître la scène. */
  onPret?: () => void;
};

const FOV = 35;

export default function SceneRayonnage(props: ProprietesScene) {
  const { leger, actif } = props;
  return (
    <Canvas
      aria-hidden="true"
      frameloop={actif ? (leger ? "demand" : "always") : "never"}
      dpr={leger ? [1, 1.25] : [1, 1.75]}
      gl={{ antialias: !leger, alpha: true, powerPreference: "low-power" }}
      camera={{ fov: FOV, near: 0.1, far: 80, position: [-6, 3, 9] }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      style={{ pointerEvents: "none" }}
    >
      <Monde {...props} />
    </Canvas>
  );
}

/* ------------------------------------------------------------------ */

const tmpMatrice = new THREE.Matrix4();
const tmpPosition = new THREE.Vector3();
const tmpEchelle = new THREE.Vector3();
const identite = new THREE.Quaternion();
// Objets de calcul réutilisés à chaque image (aucune allocation dans la boucle d'animation).
const direction = new THREE.Vector3();
const position = new THREE.Vector3();
const couleur = new THREE.Color();

/** Pose chaque boîte (position + taille) dans un maillage instancié. */
function poser(maillage: THREE.InstancedMesh | null, boites: Boite[]) {
  if (!maillage) return;
  boites.forEach((b, i) => {
    tmpMatrice.compose(tmpPosition.set(b.x, b.y, b.z), identite, tmpEchelle.set(b.sx, b.sy, b.sz));
    maillage.setMatrixAt(i, tmpMatrice);
  });
  maillage.instanceMatrix.needsUpdate = true;
  maillage.computeBoundingSphere();
}

const lisse = (t: number) => t * t * (3 - 2 * t);

function Monde({ vue, travees, couleurs, leger, actif, onPret }: ProprietesScene) {
  const r = useMemo(() => construireRayonnage({ vue, travees, graine: vue === "allee" ? 11 : 7 }), [vue, travees]);
  const camera = useThree((s) => s.camera);
  const taille = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const refMontants = useRef<THREE.InstancedMesh>(null);
  const refPalettes = useRef<THREE.InstancedMesh>(null);
  const refCartons = useRef<THREE.InstancedMesh>(null);
  const refLisses = useRef<(THREE.InstancedMesh | null)[]>([]);
  const refDrone = useRef<THREE.Group>(null);
  const refChariot = useRef<THREE.Group>(null);
  const refCartonChariot = useRef<THREE.MeshStandardMaterial>(null);

  // Couleur de chaque niveau de lisses : celle d'une section (on recommence si l'on en voit moins de 3).
  const teintes = useMemo(() => DIM.niveaux.map((_, n) => new THREE.Color(couleurs[n % couleurs.length] ?? "#8052ff")), [couleurs]);

  // Cartons : teinte kraft, légèrement colorée par la section du niveau ; plus claire au passage du drone.
  const { bases, eclairees } = useMemo(() => {
    const kraft = new THREE.Color("#5a4a3a");
    const bases = r.cartons.map((c, i) => kraft.clone().lerp(teintes[c.niveau], 0.22).multiplyScalar(0.85 + ((i * 37) % 10) / 50));
    const eclairees = bases.map((b, i) => b.clone().lerp(teintes[r.cartons[i].niveau], 0.55).multiplyScalar(2.1));
    return { bases, eclairees };
  }, [r, teintes]);

  useLayoutEffect(() => {
    poser(refMontants.current, r.montants);
    poser(refPalettes.current, r.palettes);
    poser(refCartons.current, r.cartons);
    r.lisses.forEach((niveau, n) => poser(refLisses.current[n], niveau));
    const cartons = refCartons.current;
    if (cartons) {
      bases.forEach((c, i) => cartons.setColorAt(i, c));
      if (cartons.instanceColor) cartons.instanceColor.needsUpdate = true;
    }
    invalidate();
  }, [r, bases, invalidate]);

  // Croisillons des échelles et marquage au sol de l'allée.
  const croisillons = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(r.croisillons, 3));
    return g;
  }, [r]);
  const sol = useMemo(() => {
    const pts: number[] = [];
    const etendue = r.largeur / 2 + 6;
    const pas = 1.2;
    for (let x = -etendue; x <= etendue; x += pas) pts.push(x, 0, -8, x, 0, 8);
    for (let z = -8; z <= 8; z += pas) pts.push(-etendue, 0, z, etendue, 0, z);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [r]);
  useEffect(
    () => () => {
      croisillons.dispose();
      sol.dispose();
    },
    [croisillons, sol],
  );

  // Pointeur (ordinateur) : la caméra suit très légèrement la souris.
  const pointeur = useRef({ x: 0, y: 0, cx: 0, cy: 0 });
  useEffect(() => {
    if (leger) return;
    const bouger = (e: PointerEvent) => {
      pointeur.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointeur.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", bouger, { passive: true });
    return () => window.removeEventListener("pointermove", bouger);
  }, [leger]);

  // Téléphone : 30 images/s suffisent pour un décor.
  useEffect(() => {
    if (!leger || !actif) return;
    const minuterie = window.setInterval(() => invalidate(), 1000 / 30);
    return () => window.clearInterval(minuterie);
  }, [leger, actif, invalidate]);

  // Cadrage : point visé et direction de la caméra selon la vue.
  const cadrage = useMemo(
    () =>
      vue === "facade"
        ? { cible: new THREE.Vector3(0, 1.55, 0), direction: new THREE.Vector3(-0.58, 0.3, 1).normalize(), largeur: r.largeur * 1.08, hauteur: 4.3 }
        : { cible: new THREE.Vector3(3, 1.1, 0), direction: new THREE.Vector3(-1, 0.46, 0.06).normalize(), largeur: r.profondeur * 1.7, hauteur: 5.2 },
    [vue, r],
  );

  // Chariot : range un carton dans un emplacement vide, le laisse, puis le retire.
  const vides = r.vides;
  const chariot = useRef({ etape: 0, debut: 0, place: 0 });
  const temps = useRef(0);
  const pret = useRef(false);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    temps.current += dt;
    const t = temps.current;

    // Caméra : lente dérive + parallaxe du pointeur (lissée).
    const p = pointeur.current;
    p.cx += (p.x - p.cx) * Math.min(1, dt * 2.5);
    p.cy += (p.y - p.cy) * Math.min(1, dt * 2.5);
    const aspect = taille.width / Math.max(taille.height, 1);
    const distance = distanceCadrage(cadrage.largeur, cadrage.hauteur, FOV, aspect);
    const lacet = Math.sin(t * 0.07) * 0.06 + p.cx * 0.14;
    direction.copy(cadrage.direction).applyAxisAngle(THREE.Object3D.DEFAULT_UP, lacet);
    direction.y += p.cy * -0.05;
    camera.position.copy(cadrage.cible).addScaledVector(direction.normalize(), distance);
    camera.lookAt(cadrage.cible);

    // Drone : va et vient devant les rayons (dans l'allée), avec un léger flottement.
    const demi = r.largeur / 2 - 0.5;
    const aller = (1 - Math.cos((t / 11) * Math.PI * 2)) / 2; // 0 → 1 → 0 en 11 s
    const xDrone = -demi + aller * 2 * demi;
    const zDrone = vue === "facade" ? DIM.profondeur / 2 + 0.75 : Math.sin(t * 0.6) * 0.45;
    const yDrone = 1.95 + Math.sin(t * 1.8) * 0.07;
    refDrone.current?.position.set(xDrone, yDrone, zDrone);

    // Les cartons proches du drone s'éclairent.
    const cartons = refCartons.current;
    if (cartons) {
      r.cartons.forEach((c, i) => {
        const d = Math.hypot(c.x - xDrone, c.y - yDrone, c.z - zDrone);
        const k = Math.max(0, 1 - d / 1.7);
        cartons.setColorAt(i, couleur.copy(bases[i]).lerp(eclairees[i], k * k));
      });
      if (cartons.instanceColor) cartons.instanceColor.needsUpdate = true;
    }

    // Chariot (mouvement de stock), étape par étape.
    const g = refChariot.current;
    if (g && vides.length) {
      const c = chariot.current;
      const empl: Emplacement = vides[c.place % vides.length];
      const durees = [0.5, 1.4, 2.8, 1.4, 0.5, 0.8]; // apparaît, entre, reste, sort, disparaît, pause
      let e = (t - c.debut) / durees[c.etape];
      if (e >= 1) {
        c.etape = (c.etape + 1) % durees.length;
        c.debut = t;
        if (c.etape === 0) c.place = (c.place + 3) % vides.length;
        e = 0;
      }
      const dehors = empl.z + empl.face * (DIM.profondeur / 2 + 1.25);
      const z = c.etape === 0 || c.etape >= 4 ? dehors : c.etape === 1 ? dehors + (empl.z - dehors) * lisse(e) : c.etape === 2 ? empl.z : empl.z + (dehors - empl.z) * lisse(e);
      const echelle = c.etape === 0 ? lisse(e) : c.etape === 4 ? 1 - lisse(e) : c.etape === 5 ? 0 : 1;
      position.set(empl.x, empl.y, z);
      g.position.copy(position);
      g.scale.setScalar(Math.max(echelle, 0.0001));
      if (refCartonChariot.current) refCartonChariot.current.color.copy(teintes[empl.niveau]).multiplyScalar(0.5);
    }

    if (!pret.current) {
      pret.current = true;
      onPret?.();
    }
  });

  const hCarton = 0.62;

  return (
    <>
      <fog attach="fog" args={["#000000", 7, vue === "allee" ? 26 : 24]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={["#c7d2ff", "#050505", 0.55]} />
      <directionalLight position={[-4, 8, 6]} intensity={1.6} />

      {/* Sol : grille discrète */}
      <lineSegments geometry={sol}>
        <lineBasicMaterial color="#1b1b24" transparent opacity={0.8} />
      </lineSegments>

      {/* Montants */}
      <instancedMesh ref={refMontants} args={[undefined, undefined, r.montants.length]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#3b404d" metalness={0.65} roughness={0.42} />
      </instancedMesh>

      {/* Croisillons des échelles */}
      <lineSegments geometry={croisillons}>
        <lineBasicMaterial color="#555c6c" transparent opacity={0.75} />
      </lineSegments>

      {/* Lisses : une couleur par niveau (celle d'une section), légèrement lumineuses */}
      {r.lisses.map((niveau, n) => (
        <instancedMesh
          key={n}
          ref={(m) => {
            refLisses.current[n] = m;
          }}
          args={[undefined, undefined, niveau.length]}
          frustumCulled={false}
        >
          <boxGeometry />
          <meshStandardMaterial color={teintes[n]} emissive={teintes[n]} emissiveIntensity={0.7} metalness={0.3} roughness={0.4} />
        </instancedMesh>
      ))}

      {/* Palettes et cartons */}
      <instancedMesh ref={refPalettes} args={[undefined, undefined, r.palettes.length]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#3a2c20" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={refCartons} args={[undefined, undefined, r.cartons.length]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#ffffff" roughness={0.78} />
      </instancedMesh>

      {/* Chariot : une palette chargée qui entre et sort d'un emplacement vide */}
      <group ref={refChariot} scale={0.0001}>
        <mesh position={[0, DIM.palette.h / 2 - DIM.palette.h, 0]} scale={[DIM.palette.l, DIM.palette.h, DIM.palette.p]}>
          <boxGeometry />
          <meshStandardMaterial color="#3a2c20" roughness={0.9} />
        </mesh>
        <mesh position={[0, hCarton / 2, 0]} scale={[1.02, hCarton, 0.86]}>
          <boxGeometry />
          <meshStandardMaterial ref={refCartonChariot} color="#5a4a3a" emissive="#ffffff" emissiveIntensity={0.06} roughness={0.7} />
        </mesh>
      </group>

      {/* Drone d'inventaire : une petite lumière qui balaie les rayons */}
      <group ref={refDrone}>
        <mesh>
          <sphereGeometry args={[0.07, leger ? 10 : 16, leger ? 8 : 12]} />
          <meshBasicMaterial color="#e9f3ff" />
        </mesh>
        <mesh scale={[1, 0.25, 1]}>
          <torusGeometry args={[0.16, 0.012, 6, leger ? 18 : 32]} />
          <meshBasicMaterial color="#9fb7ff" transparent opacity={0.7} />
        </mesh>
        <pointLight color="#cfe0ff" intensity={leger ? 5 : 7} distance={4.5} decay={2} />
      </group>
    </>
  );
}
