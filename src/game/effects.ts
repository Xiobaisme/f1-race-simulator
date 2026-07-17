// ============================================================
// Visual effects: rain, spray, dust, sparks (Cannon.js), skid marks
// ============================================================
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// ---------------- RAIN ----------------
export class RainEffect {
  points: THREE.Points;
  velocities: Float32Array;
  count = 1200;
  area = 220;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * this.area;
      pos[i * 3 + 1] = Math.random() * 60;
      pos[i * 3 + 2] = (Math.random() - 0.5) * this.area;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xaaccee, size: 0.14, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.velocities = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) this.velocities[i] = 55 + Math.random() * 25;
    scene.add(this.points);
  }

  update(dt: number, center: THREE.Vector3, intensity: number, wind: THREE.Vector3): void {
    const mat = this.points.material as THREE.PointsMaterial;
    mat.opacity = intensity * 0.55;
    this.points.visible = intensity > 0.02;
    if (!this.points.visible) return;
    const pos = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      arr[i * 3 + 1] -= this.velocities[i] * dt;
      arr[i * 3] += wind.x * dt;
      arr[i * 3 + 2] += wind.z * dt;
      if (arr[i * 3 + 1] < 0) {
        arr[i * 3] = center.x + (Math.random() - 0.5) * this.area;
        arr[i * 3 + 1] = 40 + Math.random() * 25;
        arr[i * 3 + 2] = center.z + (Math.random() - 0.5) * this.area;
      }
    }
    pos.needsUpdate = true;
  }
}

// ---------------- SPRAY & DUST (car roostertails) ----------------
export class SprayEffect {
  points: THREE.Points;
  count = 700;
  life: Float32Array;
  vel: Float32Array;
  cursor = 0;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) pos[i * 3 + 1] = -100;
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xbbbbbb, size: 0.55, transparent: true, opacity: 0.35,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.life = new Float32Array(this.count);
    this.vel = new Float32Array(this.count * 3);
    scene.add(this.points);
  }

  emit(pos: THREE.Vector3, back: THREE.Vector3, amount: number, spread: number, color?: number): void {
    const mat = this.points.material as THREE.PointsMaterial;
    if (color !== undefined) mat.color.set(color);
    const attr = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let k = 0; k < amount; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      arr[i * 3] = pos.x + (Math.random() - 0.5) * spread;
      arr[i * 3 + 1] = 0.2 + Math.random() * 0.4;
      arr[i * 3 + 2] = pos.z + (Math.random() - 0.5) * spread;
      this.vel[i * 3] = back.x * (2 + Math.random() * 6) + (Math.random() - 0.5) * 3;
      this.vel[i * 3 + 1] = 1.5 + Math.random() * 3.5;
      this.vel[i * 3 + 2] = back.z * (2 + Math.random() * 6) + (Math.random() - 0.5) * 3;
      this.life[i] = 0.6 + Math.random() * 0.7;
    }
  }

  update(dt: number): void {
    const attr = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      arr[i * 3] += this.vel[i * 3] * dt;
      arr[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3 + 1] -= 4 * dt;
      if (this.life[i] <= 0) arr[i * 3 + 1] = -100;
    }
    attr.needsUpdate = true;
  }
}

// ---------------- SPARKS (Cannon.js physics) ----------------
export class SparksEffect {
  world: CANNON.World;
  points: THREE.Points;
  bodies: (CANNON.Body | null)[];
  count = 150;
  cursor = 0;
  life: Float32Array;

  constructor(scene: THREE.Scene) {
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -22, 0) });
    const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);

    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) pos[i * 3 + 1] = -100;
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffcc44, size: 0.16, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.bodies = new Array(this.count).fill(null);
    this.life = new Float32Array(this.count);
    scene.add(this.points);
  }

  burst(origin: THREE.Vector3, amount: number, power = 8): void {
    for (let k = 0; k < amount; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      if (this.bodies[i]) this.world.removeBody(this.bodies[i]!);
      const body = new CANNON.Body({
        mass: 0.02,
        shape: new CANNON.Sphere(0.03),
        position: new CANNON.Vec3(origin.x, Math.max(0.2, origin.y), origin.z),
        velocity: new CANNON.Vec3(
          (Math.random() - 0.5) * power,
          Math.random() * power * 0.7,
          (Math.random() - 0.5) * power,
        ),
      });
      this.world.addBody(body);
      this.bodies[i] = body;
      this.life[i] = 0.5 + Math.random() * 0.8;
    }
  }

  update(dt: number): void {
    this.world.step(1 / 60, Math.min(dt, 0.05), 3);
    const attr = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const b = this.bodies[i];
      if (!b) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.world.removeBody(b);
        this.bodies[i] = null;
        arr[i * 3 + 1] = -100;
        continue;
      }
      arr[i * 3] = b.position.x;
      arr[i * 3 + 1] = b.position.y;
      arr[i * 3 + 2] = b.position.z;
    }
    attr.needsUpdate = true;
  }
}

// ---------------- SKID MARKS ----------------
export class SkidMarks {
  mesh: THREE.InstancedMesh;
  count = 500;
  cursor = 0;
  ages: Float32Array;
  dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(0.32, 3.2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0a0a0a, transparent: true, opacity: 0.55, depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.count);
    this.mesh.frustumCulled = false;
    this.ages = new Float32Array(this.count).fill(999);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.count; i++) this.mesh.setMatrixAt(i, zero);
    scene.add(this.mesh);
  }

  add(pos: THREE.Vector3, heading: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.dummy.position.set(pos.x, 0.008 + (i % 5) * 0.0012, pos.z);
    this.dummy.rotation.set(0, heading, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.ages[i] = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number): void {
    for (let i = 0; i < this.count; i++) {
      if (this.ages[i] > 40) continue;
      this.ages[i] += dt;
      if (this.ages[i] > 40) {
        const zero = new THREE.Matrix4().makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, zero);
        this.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
}