/* ============================ endless sand (only for worlds with WORLD.endless) ============================ */
// Past the bounds the ground goes on forever as repeating dunes (WORLD.endless.height / outerHeight in GLSL). Three nested flat grids follow the camera,
// snapped to their cell size so vertices don't swim, and are displaced by hAt in the vertex shader: fine near you, coarser out to the painted ranges,
// each with a hole where the finer one is. All are toon-lit like the terrain (patchToon: cloud shadows, wetness, fog) and discard inside the bounds, with a little overlap.
const SAND = ENDLESS && (() => {
  const OVER = 2.5, sandCol = new THREE.Color().setRGB(...ENDLESS.sand, THREE.SRGBColorSpace), meshes = [];
  const BOUNDS = `const vec2 SB0 = vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)}), SB1 = vec2(${(X0 + WX).toFixed(1)}, ${(Z0 + WZ).toFixed(1)});\n`;
  const level = (cell, n, inner, innerCell, drop) => {
    const g = new THREE.PlaneGeometry(cell * n, cell * n, n, n).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshToonMaterial({ color: sandCol, gradientMap: gradTex }), uC = { value: new THREE.Vector2() };
    mat.onBeforeCompile = sh => {
      patchToon(sh); sh.uniforms.uHeight = U.uHeight; sh.uniforms.uSandC = uC;
      sh.vertexShader = GLSL + BOUNDS + 'varying vec3 vSW;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `vec2 sw = (modelMatrix * vec4(position, 1.0)).xz; const float E = ${(cell * 0.75).toFixed(3)};
  vec2 sd0 = max(SB0 - sw, sw - SB1); float sh0 = hAt(sw) - ${drop.toFixed(2)} - 0.25 * clamp(-max(sd0.x, sd0.y) / ${OVER.toFixed(2)}, 0.0, 1.0);   // tucked under the terrain where they overlap
  vec3 objectNormal = normalize(vec3(hAt(sw - vec2(E, 0.0)) - hAt(sw + vec2(E, 0.0)), 2.0 * E, hAt(sw - vec2(0.0, E)) - hAt(sw + vec2(0.0, E))));`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.y = sh0; vSW = vec3(sw.x, sh0, sw.y);');
      sh.fragmentShader = BOUNDS + 'uniform vec2 uSandC;\nvarying vec3 vSW;\n' + sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  vec2 sd = max(SB0 - vSW.xz, vSW.xz - SB1); float sEdge = max(sd.x, sd.y);
  if (sEdge < -${OVER.toFixed(2)}) discard;${inner ? `
  vec2 ci = abs(vSW.xz - uSandC); if (max(ci.x, ci.y) < ${inner.toFixed(1)}) discard;` : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  {   // wind ripples across the wind, and broad tonal drifts; faded in from the seam so the edge of the world's own ground doesn't show
    vec2 p = vSW.xz, wd = normalize(uWind + vec2(1e-4)), pp = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
    float k = smoothstep(0.0, 30.0, sEdge);
    float ph = pp.x * 2.6 + vnoise(pp * vec2(0.04, 0.09)) * 9.0 + vnoise(pp * vec2(0.2, 0.5)) * 1.2, fw = fwidth(ph);
    float rip = (smoothstep(-0.2, 0.7, sin(ph)) - 0.5) * (1.0 - smoothstep(0.5, 1.4, fw)) * smoothstep(0.2, 0.55, vnoise(p * 0.05 + 9.0));
    float ph2 = pp.x * 0.7 + vnoise(pp * vec2(0.015, 0.035)) * 8.0, fw2 = fwidth(ph2);
    rip += (smoothstep(0.3, 0.95, sin(ph2)) - 0.4) * 0.6 * (1.0 - smoothstep(0.5, 1.4, fw2));
    float tone = (vnoise(p * 0.012) - 0.5) * 0.12 + (vnoise(p * 0.06 + 3.0) - 0.5) * 0.06;
    diffuseColor.rgb *= 1.0 + (rip * 0.09 + tone) * k;
  }`);
    };
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1;   // after the terrain, so most of what it hides is depth-rejected
    m.userData.reach = cell * n / 2 + OVER;
    if (!inner && Q.sandShadow !== false) {   // the fine grid casts dune shadows too (the shadow camera only covers ±80 m around you)
      m.castShadow = true; m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      m.customDepthMaterial.onBeforeCompile = sh => {   // inside the bounds the terrain casts its own shadows
        sh.uniforms.uHeight = U.uHeight; sh.vertexShader = GLSL + 'varying vec2 vSW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSW = (modelMatrix * vec4(position, 1.0)).xz; transformed.y = hAt(vSW);');
        sh.fragmentShader = BOUNDS + 'varying vec2 vSW;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  vec2 sd = max(SB0 - vSW, vSW - SB1); if (max(sd.x, sd.y) < 0.0) discard;');
      };
    }
    m.onBeforeRender = () => {   // follow the camera (also in the shadow pass, whose camera is the sun), snapped to the cell
      const cam = camera;
      m.position.set(Math.round(cam.position.x / cell) * cell, 0, Math.round(cam.position.z / cell) * cell); m.updateMatrixWorld();
      if (inner) uC.value.set(Math.round(cam.position.x / innerCell) * innerCell, Math.round(cam.position.z / innerCell) * innerCell);
    };
    scene.add(m); meshes.push(m);
  };
  level(2, 180, 0, 0, 0);               // fine: ±180 m, as fine as the terrain so dune crests cast clean shadows
  level(8, 220, 165, 2, 0.15);          // ±880 m; each coarser level sits a little lower, so where it overlaps the finer one it doesn't fight
  level(32, 260, 850, 8, 0.6);          // ±4160 m, out under the painted ranges
  return meshes;
})();
// per frame: a level whose square can't reach past the bounds would only be discarded pixel by pixel, so skip it (its coarser neighbour's hole lies inside the bounds too);
// the fine grid only casts shadows when the shadow camera (±80 m) can see sand outside the bounds
function updateSand() {
  const e = edgeOut(camera.position.x, camera.position.z);
  for (const m of SAND) m.visible = e > -m.userData.reach;
  if (SAND[0].customDepthMaterial) SAND[0].castShadow = e > -90;
}
